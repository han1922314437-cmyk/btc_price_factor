"""Local Next.js development server with optional fast-forward updates."""
import os
from pathlib import Path
import socket
import subprocess
import sys
import threading
import time
import webbrowser
from http.server import ThreadingHTTPServer
from urllib.request import build_opener, ProxyHandler

ROOT = Path(__file__).resolve().parents[1]
APP = ROOT / "btc-intelligence/frontend-v2"
BRANCH = "frontend-v2"
sys.path[:0] = [str(ROOT), str(APP)]
import start
import daily
from preview import Preview


def git(*args):
    return subprocess.check_output(
        ["git", *args], cwd=ROOT, timeout=20, text=True,
        stderr=subprocess.PIPE, env=dict(os.environ, GIT_TERMINAL_PROMPT="0")
    ).strip()


def sync():
    def clean():
        return (git("branch", "--show-current") == BRANCH and
                not git("status", "--porcelain", "--untracked-files=normal"))
    if not clean():
        return "暂停同步，请确认当前是 frontend-v2 分支且没有未提交的修改。"
    git("fetch", "--no-tags", "origin", BRANCH)
    target = git("rev-parse", "FETCH_HEAD")
    if target == git("rev-parse", "HEAD"):
        return ""
    if not clean():
        return "检测到本地改动，已暂停同步。"
    if git("merge-base", "HEAD", target) != git("rev-parse", "HEAD"):
        return "本地存在独立提交，已跳过自动合并。"
    changed = git("diff", "--name-only", "HEAD", target).splitlines()
    git("merge", "--ff-only", target)
    if any(name.endswith(("package.json", "package-lock.json", ".py", "prepare.mjs"))
           for name in changed):
        return "代码已同步，启动脚本或依赖有变化，请重启开发服务。"
    if any(name.startswith("btc-intelligence/public/js/") for name in changed):
        subprocess.run(["node", "prepare.mjs"], cwd=APP, check=True)
    return "已同步 " + target[:8]


def watch():
    previous = ""
    while True:
        try:
            message = sync()
        except (OSError, subprocess.SubprocessError):
            message = "GitHub 同步暂不可用，继续使用本地代码，稍后重试。"
        if message and message != previous:
            print(message, flush=True)
        previous = message
        time.sleep(15)


def open_page(url):
    client = build_opener(ProxyHandler({}))
    for _ in range(60):
        try:
            with client.open(url, timeout=30):
                print("开发服务已就绪　" + url, flush=True)
                if not os.environ.get("BTC_NO_OPEN"):
                    webbrowser.open(url)
                return
        except OSError:
            time.sleep(1)


def main():
    start.prepare(build=False)
    subprocess.run(["node", "prepare.mjs"], cwd=APP, check=True)
    host = "127.0.0.1"
    with socket.socket() as probe:
        try:
            probe.bind((host, 3000))
        except OSError:
            probe.bind((host, 0))
        port = probe.getsockname()[1]
    with ThreadingHTTPServer((host, 0), Preview) as backend:
        threading.Thread(target=backend.serve_forever, daemon=True).start()
        daily.start()
        url = f"http://{host}:{port}/v2/"
        print("开发预览　" + url + "　按 Control + C 停止", flush=True)
        env = dict(os.environ, BTC_DEV_BACKEND=f"http://{host}:{backend.server_port}")
        with subprocess.Popen(["node", "node_modules/next/dist/bin/next", "dev",
                               "--webpack", "--hostname", host, "--port", str(port)],
                              cwd=APP, env=env) as server:
            try:
                threading.Thread(target=open_page, args=(url,), daemon=True).start()
                if not os.environ.get("BTC_NO_SYNC"):
                    threading.Thread(target=watch, daemon=True).start()
                return server.wait()
            finally:
                if server.poll() is None:
                    server.terminate()


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        pass
