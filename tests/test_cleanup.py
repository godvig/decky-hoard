"""What clean-up may remove, and above all what it may not. Synthetic libraries only."""

import os
import sys

import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import cleanup
from test_scanner import MB, vdf_object, write, write_shortcuts


@pytest.fixture
def home(tmp_path):
    return str(tmp_path / "home")


@pytest.fixture
def steam(home):
    path = os.path.join(home, ".local/share/Steam")
    os.makedirs(os.path.join(path, "steamapps"))
    return path


def library_file(steam, libraries):
    """libraryfolders.vdf for {path: [installed appids]}."""
    body = "".join(
        f'\t"{i}"\n\t{{\n\t\t"path"\t\t"{path}"\n\t\t"apps"\n\t\t{{\n'
        + "".join(f'\t\t\t"{appid}"\t\t"1"\n' for appid in apps)
        + "\t\t}\n\t}\n"
        for i, (path, apps) in enumerate(libraries.items()))
    with open(os.path.join(steam, "steamapps/libraryfolders.vdf"), "w") as f:
        f.write(f'"libraryfolders"\n{{\n{body}}}\n')


def cache(library, kind, appid, size=1 * MB):
    path = os.path.join(library, "steamapps", kind, str(appid))
    write(os.path.join(path, "data.bin"), size)
    return path


def test_parse_vdf_reads_nested_keys():
    assert cleanup.parse_vdf('"a"\n{\n\t"b"\t"1"\n\t"c"\n\t{\n\t\t"d"\t"2"\n\t}\n}\n') == {"a": {"b": "1", "c": {"d": "2"}}}


def test_finds_caches_and_prefixes_of_apps_not_installed(home, steam):
    library_file(steam, {steam: [10]})
    cache(steam, "shadercache", 10)
    old = cache(steam, "shadercache", 20, 3 * MB)
    prefix = cache(steam, "compatdata", 30, 2 * MB)
    found = cleanup.find(home)
    assert found["ok"]
    assert [(e["path"], e["bytes"]) for e in found["shader"]] == [(old, 3 * MB)]
    assert [e["path"] for e in found["prefixes"]] == [prefix]
    assert found["shader"][0]["shown"] == "~/.local/share/Steam/steamapps/shadercache/20"


def test_shortcuts_on_any_account_keep_their_caches(home, steam):
    library_file(steam, {steam: []})
    write_shortcuts(home, {"appid": 3000000001, "AppName": "Shortcut", "Exe": '"/x"'})
    cache(steam, "shadercache", 3000000001)
    cache(steam, "compatdata", 3000000001)
    found = cleanup.find(home)
    assert (found["shader"], found["prefixes"]) == ([], [])


def test_a_missing_library_stops_everything(home, steam, tmp_path):
    card = str(tmp_path / "sdcard")
    library_file(steam, {steam: [], card: [40]})
    cache(steam, "shadercache", 50)
    found = cleanup.find(home)
    assert not found["ok"]
    assert found["shader"] == []
    assert found["missing"] == [card]


def test_a_game_listed_only_in_libraryfolders_counts_as_installed(home, steam, tmp_path):
    card = str(tmp_path / "sdcard")
    os.makedirs(os.path.join(card, "steamapps"))
    library_file(steam, {steam: [], card: [60]})
    cache(steam, "shadercache", 60)
    assert cleanup.find(home)["shader"] == []


def test_symlinks_and_odd_names_are_never_listed(home, steam, tmp_path):
    library_file(steam, {steam: []})
    target = str(tmp_path / "elsewhere")
    write(os.path.join(target, "precious.bin"), 1 * MB)
    os.makedirs(os.path.join(steam, "steamapps/shadercache"))
    os.symlink(target, os.path.join(steam, "steamapps/shadercache/70"))
    cache(steam, "shadercache", "notanappid")
    assert cleanup.find(home)["shader"] == []


def test_remove_takes_only_what_a_fresh_look_still_allows(home, steam, tmp_path):
    library_file(steam, {steam: []})
    old = cache(steam, "shadercache", 80, 2 * MB)
    now_installed = cache(steam, "shadercache", 81)
    prefix = cache(steam, "compatdata", 82)
    game = os.path.join(steam, "steamapps/common/Game")
    write(os.path.join(game, "game.bin"), 1 * MB)
    # Installed after the user looked at the list.
    library_file(steam, {steam: [81]})
    log = str(tmp_path / "cleanup.log")
    result = cleanup.remove_shader_caches(home, [old, now_installed, prefix, game], log)
    assert not os.path.exists(old)
    assert all(os.path.exists(path) for path in (now_installed, prefix, game))
    assert result["bytes"] == 2 * MB
    assert result["removed"] == ["~/.local/share/Steam/steamapps/shadercache/80"]
    assert len(result["skipped"]) == 3
    with open(log) as f:
        assert f.read().split("\t")[1:] == ["removed", str(2 * MB), old + "\n"]


def test_remove_does_nothing_while_a_library_is_missing(home, steam, tmp_path):
    library_file(steam, {steam: [], str(tmp_path / "sdcard"): []})
    old = cache(steam, "shadercache", 90)
    result = cleanup.remove_shader_caches(home, [old], str(tmp_path / "cleanup.log"))
    assert os.path.exists(old)
    assert result["removed"] == []


def test_remove_prefix_takes_one_leftover_prefix_and_nothing_else(home, steam, tmp_path):
    library_file(steam, {steam: [71]})
    prefix = cache(steam, "compatdata", 70, 3 * MB)
    installed = cache(steam, "compatdata", 71)
    shader = cache(steam, "shadercache", 72)
    log = str(tmp_path / "cleanup.log")
    for path in (installed, shader):
        assert cleanup.remove_prefix(home, path, log)["removed"] == []
    assert os.path.exists(installed) and os.path.exists(shader)
    result = cleanup.remove_prefix(home, prefix, log)
    assert not os.path.exists(prefix)
    assert result["bytes"] == 3 * MB
    assert result["removed"] == ["~/.local/share/Steam/steamapps/compatdata/70"]


SHORTCUT = {"appid": 3000000001, "AppName": "Game", "Exe": '"/x"'}
# Ends like a real file: one byte each for the entry, the shortcuts block and the root.
WHOLE = vdf_object({"shortcuts": {"0": SHORTCUT}})


def shortcuts_file(home, data):
    write_shortcuts(home)
    path = os.path.join(home, ".local/share/Steam/userdata/123/config/shortcuts.vdf")
    with open(path, "wb") as f:
        f.write(data)
    return path


@pytest.mark.parametrize("data", [
    b"",
    WHOLE[:20],
    # Cut between two entries: every field read so far is whole.
    WHOLE[:-2],
    WHOLE[:-1],
    WHOLE + b"junk",
    # A field type the parser doesn't know.
    WHOLE[:-3] + b"\x07new\0" + bytes(8) + b"\x08\x08\x08",
    vdf_object({"somethingelse": {}}),
    vdf_object({"shortcuts": {"0": {"AppName": "No id", "Exe": '"/x"'}}}),
    vdf_object({"shortcuts": {"0": {"appid": "3000000001", "Exe": '"/x"'}}}),
], ids=["empty", "cut mid-string", "cut between entries", "no end byte", "trailing bytes", "unknown type",
        "no shortcuts block", "entry without appid", "appid as text"])
def test_a_shortcuts_file_that_cannot_be_read_whole_stops_everything(home, steam, tmp_path, data):
    library_file(steam, {steam: []})
    path = shortcuts_file(home, data)
    prefix = cache(steam, "compatdata", 3000000001)
    found = cleanup.find(home)
    assert not found["ok"]
    assert (found["shader"], found["prefixes"]) == ([], [])
    assert found["unreadable"] == ["~" + path[len(home):]]
    assert cleanup.remove_prefix(home, prefix, str(tmp_path / "log"))["removed"] == []
    assert os.path.exists(prefix)


def test_a_shortcuts_file_that_cannot_be_opened_stops_everything(home, steam):
    library_file(steam, {steam: []})
    # A folder where the file should be fails to open, also when the tests run as root.
    os.makedirs(os.path.join(steam, "userdata/123/config/shortcuts.vdf"))
    assert not cleanup.find(home)["ok"]


@pytest.mark.parametrize("data", [WHOLE, WHOLE + b"\x08", vdf_object({"Shortcuts": {}})],
                         ids=["as Steam ends it", "an extra end byte", "no shortcuts, other key case"])
def test_a_whole_shortcuts_file_is_read(home, steam, data):
    library_file(steam, {steam: []})
    shortcuts_file(home, data)
    assert cleanup.find(home)["ok"]


def test_an_account_without_shortcuts_is_not_a_problem(home, steam):
    library_file(steam, {steam: []})
    os.makedirs(os.path.join(steam, "userdata/456/config"))
    write(os.path.join(steam, "userdata/a-stray-file"))
    write_shortcuts(home)
    assert cleanup.find(home)["ok"]


@pytest.mark.parametrize("text", [
    None,
    "",
    '"libraryfolders"\n{\n',
    '"libraryfolders"\n{\n}\n',
    '"libraryfolders"\n{\n\t"0"\n\t{\n\t\t"path"\t\t"/a"\n\t}\n',
    '"libraryfolders"\n{\n}\n}\n',
    '"somethingelse"\n{\n}\n',
    # The old layout, a path straight under each number, which would be read as no library at all.
    '"LibraryFolders"\n{\n\t"1"\t\t"/run/media/sd"\n}\n',
], ids=["missing", "empty", "cut off", "no libraries", "cut after an entry", "extra brace", "wrong block", "old layout"])
def test_a_library_file_that_cannot_be_trusted_stops_everything(home, steam, text):
    if text is not None:
        with open(os.path.join(steam, "steamapps/libraryfolders.vdf"), "w") as f:
            f.write(text)
    prefix = cache(steam, "compatdata", 40)
    found = cleanup.find(home)
    assert not found["ok"]
    assert found["prefixes"] == []
    assert found["unreadable"] == ["~/.local/share/Steam/steamapps/libraryfolders.vdf"]
    assert os.path.exists(prefix)


@pytest.mark.parametrize("fields", [
    {"Exe": '"{game}/game.exe"'},
    {"Exe": "{game}/game.exe -windowed"},
    {"Exe": '"/usr/bin/wine"', "StartDir": '"{game}"'},
    {"Exe": '"/usr/bin/wine"', "LaunchOptions": '"{game}/game.exe"'},
    {"Exe": '"/usr/bin/wine"', "LaunchOptions": '--path="{game}/game.exe"'},
    {"Exe": '"/x"', "LaunchOptions": 'STEAM_COMPAT_DATA_PATH="{prefix}" %command%'},
    {"Exe": '"/x"', "LaunchOptions": "STEAM_COMPAT_DATA_PATH=$HOME/.local/share/Steam/steamapps/compatdata/111 %command%"},
    {"Exe": '"{link}/game.exe"'},
], ids=["exe", "exe with arguments", "start folder", "launch option", "option with =", "compat data path",
        "compat data path with $HOME", "through a symlink"])
def test_a_prefix_a_shortcut_still_uses_is_kept(home, steam, tmp_path, fields):
    """setup.exe installed a game into its own prefix, and another shortcut now starts that game."""
    library_file(steam, {steam: []})
    prefix = cache(steam, "compatdata", 111)
    unused = cache(steam, "compatdata", 112)
    game = os.path.join(prefix, "pfx/drive_c/Games/My Game")
    write(os.path.join(game, "game.exe"), 1 * MB)
    link = os.path.join(home, "Games/link")
    os.makedirs(os.path.dirname(link))
    os.symlink(game, link)
    paths = {"game": game, "prefix": prefix, "link": link}
    write_shortcuts(home, {"appid": 222, "AppName": "My Game", **{k: v.format(**paths) for k, v in fields.items()}})
    assert [e["path"] for e in cleanup.find(home)["prefixes"]] == [unused]
    assert cleanup.remove_prefix(home, prefix, str(tmp_path / "log"))["removed"] == []
    assert os.path.exists(os.path.join(game, "game.exe"))


def test_a_prefix_holding_a_heroic_install_is_kept(home, steam):
    library_file(steam, {steam: []})
    prefix = cache(steam, "compatdata", 111)
    installed = os.path.join(prefix, "pfx/drive_c/Game")
    os.makedirs(installed)
    write(os.path.join(home, ".config/legendary/installed.json"))
    with open(os.path.join(home, ".config/legendary/installed.json"), "w") as f:
        f.write('{"abc": {"install_path": "%s"}}' % installed)
    assert cleanup.find(home)["prefixes"] == []
