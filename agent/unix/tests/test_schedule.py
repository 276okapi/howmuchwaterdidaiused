# The launchd (macOS) and systemd --user (Linux) branches with launchctl / systemctl / loginctl stubbed.
# Run: python3 agent/unix/tests/test_schedule.py
import importlib.util, os, plistlib, shutil, sys, tempfile
R = tempfile.mkdtemp(); os.environ["HOME"] = R; os.environ.pop("XDG_DATA_HOME", None); os.environ.pop("XDG_CONFIG_HOME", None)
bindir = os.path.join(R, "bin"); os.makedirs(bindir)
for tool in ("launchctl", "systemctl", "loginctl"):
    with open(os.path.join(bindir, tool), "w") as f:
        f.write('#!/bin/sh\necho "%s $*" >> "$HOME/calls.log"\n[ "$1" = "show-user" ] && echo "Linger=no"\nexit 0\n' % tool)
    os.chmod(os.path.join(bindir, tool), 0o755)
os.environ["PATH"] = bindir + ":/usr/bin:/bin"
spec = importlib.util.spec_from_file_location("agent", os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "howmuchwaterdidaiused.py"))
a = importlib.util.module_from_spec(spec); spec.loader.exec_module(a)
ok = fail = 0
def check(name, cond, info=""):
    global ok, fail
    ok += bool(cond); fail += not cond; print(("PASS " if cond else "FAIL ") + name + ("" if cond else "  " + str(info)))

# macOS
a.IS_MAC = True
how = a.schedule_mac("/Users/x/Library/Application Support/howmuchwaterdidaiused/howmuchwaterdidaiused.py", "1h")
plist = os.path.join(R, "Library/LaunchAgents/com.howmuchwaterdidaiused.agent.plist")
d = plistlib.load(open(plist, "rb"))
check("mac: plist is valid and runs this python + the agent", d["ProgramArguments"] == [sys.executable, "/Users/x/Library/Application Support/howmuchwaterdidaiused/howmuchwaterdidaiused.py", "--quiet"], d)
check("mac: every hour", d.get("StartInterval") == 3600 and d["Label"] == "com.howmuchwaterdidaiused.agent")
a.schedule_mac("/p/a.py", "1d")
d = plistlib.load(open(plist, "rb"))
check("mac: once a day at 17:30", d.get("StartCalendarInterval") == {"Hour": 17, "Minute": 30} and "StartInterval" not in d, d)
calls = open(os.path.join(R, "calls.log")).read()
check("mac: launchctl bootstrap in the user's GUI domain", "launchctl bootstrap gui/%d" % os.getuid() in calls, calls)
check("mac: unschedule removes the plist", a.unschedule() == ["launchd"] and not os.path.exists(plist))

# Linux with systemd --user
a.IS_MAC = False
how = a.schedule_linux("/home/x/.local/share/howmuchwaterdidaiused/howmuchwaterdidaiused.py", "6h")
ud = os.path.join(R, ".config/systemd/user")
svc = open(os.path.join(ud, "howmuchwaterdidaiused.service")).read(); tmr = open(os.path.join(ud, "howmuchwaterdidaiused.timer")).read()
check("linux: systemd chosen when the user instance answers", how.startswith("systemd"), how)
check("linux: service runs the agent quietly", "ExecStart=%s /home/x/.local/share/howmuchwaterdidaiused/howmuchwaterdidaiused.py --quiet" % sys.executable in svc, svc)
check("linux: timer every 6 h, catches up after sleep", "OnUnitActiveSec=21600s" in tmr and "Persistent=true" in tmr, tmr)
calls = open(os.path.join(R, "calls.log")).read()
check("linux: timer enabled", "systemctl --user enable --now howmuchwaterdidaiused.timer" in calls, calls)
check("linux: unschedule disables and removes the units", a.unschedule() == ["systemd"] and not os.path.exists(os.path.join(ud, "howmuchwaterdidaiused.timer")))
# a path with spaces is quoted for systemd / cron
check("quoting a path with spaces", a._sq("/a b/c.py") == "'/a b/c.py'" and a._sq("/a/b.py") == "/a/b.py")
shutil.rmtree(R)
print(f"\n{ok} passed, {fail} failed"); sys.exit(1 if fail else 0)
