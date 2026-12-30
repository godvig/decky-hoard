"""Leftover shader caches and Proton prefixes that Hoard may remove.

This is the one place Hoard deletes anything. The rules, all checked again right before a
removal rather than taken from an earlier list:

- Only folders directly in a library's steamapps/shadercache or steamapps/compatdata,
  named by an appid that no library lists as installed and no shortcut on any Steam
  account on the device has.
- Never a folder that a shortcut or a Heroic install still runs from, such as a prefix
  where setup.exe installed a game that another shortcut now starts.
- Nothing at all while a library in libraryfolders.vdf is missing, such as an SD card that
  isn't inserted, since its games would look uninstalled.
- Nothing at all unless libraryfolders.vdf and every account's shortcuts.vdf can be read
  whole: what they leave out would look like a leftover.
- Never a symlink.
- A Proton prefix can hold saves and settings, so it is removed one at a time, each after
  its own confirmation that says so. Shader caches can go together.
- Game folders are never touched; removing a game is Steam's own Uninstall.
"""

import os
import re
import shlex
import shutil
import struct
import time

import scanner

TOKEN = re.compile(r'"((?:[^"\\]|\\.)*)"|([{}])')
# A prefix or shader cache named in a shortcut, however the path before it is written.
NAMED_FOLDER = re.compile(r"(?:compatdata|shadercache)/+(\d+)")
HOME_VARIABLE = re.compile(r"""\$\{HOME\}|\$HOME\b|(?<![^\s"'=:])~(?=/)""")


class Unreadable(Exception):
    """A file that says what is in use can't be read whole, so nothing counts as left over."""

    def __init__(self, path: str):
        super().__init__(path)
        self.path = path


def parse_vdf(text: str, strict: bool = False) -> dict:
    """Steam's text key-value format, as nested dicts.

    Unbalanced input yields what was read, or raises ValueError with strict.
    """
    root: dict = {}
    stack = [root]
    key = None
    for quoted, brace in TOKEN.findall(text):
        if brace == "{":
            child: dict = {}
            if key is not None:
                stack[-1][key] = child
            stack.append(child)
            key = None
        elif brace == "}":
            if len(stack) > 1:
                stack.pop()
            elif strict:
                raise ValueError("vdf closes more objects than it opens")
            key = None
        elif key is None:
            key = quoted
        else:
            stack[-1][key] = quoted
            key = None
    if strict and len(stack) > 1:
        raise ValueError("vdf ends inside an object")
    return root


def _library_entries(path: str) -> list[dict]:
    """The libraries in libraryfolders.vdf, or Unreadable if it isn't all there."""
    try:
        with open(path, errors="replace") as f:
            root = parse_vdf(f.read(), strict=True)
    except (OSError, ValueError):
        raise Unreadable(path)
    blocks = [value for key, value in root.items() if key.lower() == "libraryfolders" and isinstance(value, dict)]
    entries = [value for key, value in blocks[0].items() if key.isdigit()] if blocks else []
    # Steam always lists at least its own library, each as an object with a path.
    if not entries or not all(isinstance(entry, dict) and isinstance(entry.get("path"), str) for entry in entries):
        raise Unreadable(path)
    return entries


def libraries(home: str) -> list[dict]:
    """Each Steam library with the appids it lists as installed and whether it is there now."""
    steam = os.path.join(home, ".local/share/Steam")
    found = {}
    for entry in _library_entries(os.path.join(steam, "steamapps/libraryfolders.vdf")):
        apps = entry.get("apps")
        found[entry["path"]] = set(apps) if isinstance(apps, dict) else set()
    found.setdefault(steam, set())
    result = []
    for path, apps in found.items():
        steamapps = os.path.join(path, "steamapps")
        # A manifest counts too, in case libraryfolders.vdf is behind.
        try:
            manifests = os.listdir(steamapps) if os.path.isdir(steamapps) else []
        except OSError:
            raise Unreadable(steamapps)
        for manifest in manifests:
            match = re.fullmatch(r"appmanifest_(\d+)\.acf", manifest)
            if match:
                apps.add(match.group(1))
        result.append({"path": path, "present": os.path.isdir(steamapps), "apps": apps})
    return result


def all_shortcuts(home: str) -> list[dict]:
    """Every account's shortcuts, keys in lower case. Unreadable if any can't be read whole.

    Unlike the scanner, which skips what it can't read: a shortcut skipped here would have
    its prefix, saves included, listed as left over.
    """
    userdata = os.path.join(home, ".local/share/Steam/userdata")
    try:
        accounts = sorted(os.listdir(userdata))
    except FileNotFoundError:
        return []
    except OSError:
        raise Unreadable(userdata)
    found = []
    for account in accounts:
        path = os.path.join(userdata, account, "config/shortcuts.vdf")
        try:
            with open(path, "rb") as f:
                entries = scanner.parse_shortcuts(f.read(), strict=True)
        except (FileNotFoundError, NotADirectoryError):
            continue
        except (OSError, ValueError, struct.error):
            raise Unreadable(path)
        for entry in entries:
            entry = {key.lower(): value for key, value in entry.items()}
            if (not isinstance(entry.get("appid"), int) or not entry["appid"]
                    or not all(isinstance(entry.get(key, ""), str) for key in ("exe", "startdir", "launchoptions"))):
                raise Unreadable(path)
            found.append(entry)
    return found


def _paths_in(field: str, home: str) -> list[str]:
    """What may be a path in a shortcut field. Too many only keeps more, so it guesses widely."""
    text = HOME_VARIABLE.sub(lambda _: home, field)
    try:
        tokens = shlex.split(text)
    except ValueError:
        tokens = text.split()
    # The whole field too, for an unquoted path with spaces.
    return [text.strip().strip('"')] + [token[token.index("/"):] for token in tokens if "/" in token]


def _in_use(home: str) -> tuple[set[str], set[str]]:
    """The appids to keep, and the real paths that shortcuts and Heroic installs point at."""
    ids: set[str] = set()
    paths = [path for path in scanner.load_heroic_installs(home).values() if isinstance(path, str)]
    for entry in all_shortcuts(home):
        # compatdata and shadercache name a shortcut by its appid as an unsigned 32-bit number.
        ids.add(str(entry["appid"] & 0xFFFFFFFF))
        for key in ("exe", "startdir", "launchoptions"):
            field = entry.get(key, "")
            ids.update(NAMED_FOLDER.findall(field))
            paths += _paths_in(field, home)
    # Resolved, so a shortcut that goes through a symlink into a prefix counts too.
    return ids, {os.path.realpath(path) for path in paths if path.startswith("/")}


def _holds(folder: str, paths: set[str]) -> bool:
    real = os.path.realpath(folder)
    return any(path == real or path.startswith(real + os.sep) for path in paths)


def _leftover_folders(steamapps: str, kind: str, keep: set[str]) -> list[str]:
    folder = os.path.join(steamapps, kind)
    try:
        names = sorted(os.listdir(folder))
    except OSError:
        return []
    return [os.path.join(folder, name) for name in names
            if name.isdigit() and name not in keep and not os.path.islink(os.path.join(folder, name))
            and os.path.isdir(os.path.join(folder, name))]


def find(home: str) -> dict:
    """What could be freed. A dry run: nothing is removed."""
    def stopped(missing: list[str], unreadable: list[str]) -> dict:
        return {"ok": False, "missing": [scanner._shown_path(path, home) for path in missing],
                "unreadable": [scanner._shown_path(path, home) for path in unreadable],
                "shader": [], "prefixes": [], "shader_bytes": 0, "prefix_bytes": 0}

    try:
        libs = libraries(home)
        missing = [lib["path"] for lib in libs if not lib["present"]]
        if missing:
            return stopped(missing, [])
        ids, used_paths = _in_use(home)
    except Unreadable as error:
        return stopped([], [error.path])
    keep = set().union(ids, *(lib["apps"] for lib in libs))

    def entries(kind: str) -> list[dict]:
        found = []
        for lib in libs:
            for path in _leftover_folders(os.path.join(lib["path"], "steamapps"), kind, keep):
                if _holds(path, used_paths):
                    continue
                found.append({"appid": os.path.basename(path), "path": path,
                              "shown": scanner._shown_path(path, home), "bytes": scanner.measure(path)})
        return sorted(found, key=lambda entry: entry["bytes"], reverse=True)

    shader, prefixes = entries("shadercache"), entries("compatdata")
    return {"ok": True, "missing": [], "unreadable": [], "shader": shader, "prefixes": prefixes,
            "shader_bytes": sum(entry["bytes"] for entry in shader),
            "prefix_bytes": sum(entry["bytes"] for entry in prefixes)}


def remove_leftovers(home: str, kind: str, paths: list[str], log_path: str) -> dict:
    """Remove the given leftovers of one kind, but only those a fresh find still lists.

    kind is "shadercache" or "compatdata". The list the user confirmed may be minutes old:
    a game installed since then is kept.
    """
    if kind not in ("shadercache", "compatdata"):
        return {"removed": [], "bytes": 0, "skipped": list(paths), "missing": []}
    fresh = find(home)
    if not fresh["ok"]:
        return {"removed": [], "bytes": 0, "skipped": list(paths), "missing": fresh["missing"]}
    allowed = {entry["path"]: entry for entry in fresh["shader" if kind == "shadercache" else "prefixes"]}
    removed, skipped = [], []
    with open(log_path, "a") as log:
        for path in paths:
            entry = allowed.get(path)
            # Checked once more right here: a plain folder directly in a folder of this kind.
            if entry is None or os.path.islink(path) or os.path.basename(os.path.dirname(path)) != kind:
                skipped.append(path)
                continue
            stamp = time.strftime("%Y-%m-%d %H:%M:%S")
            try:
                # rmtree removes links inside the folder, never what they point at.
                shutil.rmtree(path)
            except OSError as error:
                log.write(f"{stamp}\tfailed\t{entry['bytes']}\t{path}\t{error}\n")
                skipped.append(path)
                continue
            removed.append(entry)
            log.write(f"{stamp}\tremoved\t{entry['bytes']}\t{path}\n")
    return {"removed": [entry["shown"] for entry in removed], "bytes": sum(entry["bytes"] for entry in removed),
            "skipped": [scanner._shown_path(path, home) for path in skipped], "missing": []}


def remove_shader_caches(home: str, paths: list[str], log_path: str) -> dict:
    return remove_leftovers(home, "shadercache", paths, log_path)


def remove_prefix(home: str, path: str, log_path: str) -> dict:
    """One Proton prefix, which may hold saves: the user confirms each on its own."""
    return remove_leftovers(home, "compatdata", [path], log_path)
