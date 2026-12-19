"""One-command local preview for the BTC Intelligence V2 static export."""
import hashlib
import os
from pathlib import Path
import shutil
import subprocess
import sys
from threading import Timer
import webbrowser
from http.server import ThreadingHTTPServer

APP = Path(__file__).resolve().parent / "btc-intelligence" / "frontend-v2"
PUBLIC = APP.parent / "public"


def fingerprint(paths, seed):
    digest = hashlib.sha256(seed.encode())
    for path in sorted(paths):
        if path.is_file():
            digest.update(str(path.relative_to(APP.parent)).encode() + b"\0")
            digest.update(hashlib.sha256(path.read_bytes()).digest())
    return digest.hexdigest()


def matches(path, expected):
    return path.is_file() and path.read_text() == expected


def prepare(build=True):
    if not shutil.which("node") or not shutil.which("npm"):
        sys.exit("缺少 Node.js 或 npm，请安装 Node.js 24 后重新打开终端。")
    version = subprocess.check_output(["node", "-p",
        "process.versions.node + '-' + process.platform + '-' + process.arch"], text=True).strip()
    if tuple(map(int, version.split(".")[:2])) < (20, 9):
        sys.exit("Node.js 版本过低，请升级至 Node.js 24。")
    deps = fingerprint([APP / "package.json", APP / "package-lock.json"], version)
    stamp = APP / "node_modules/.btc-deps"
    install = not matches(stamp, deps) or not (APP / "node_modules/.bin/next").exists()
    if install:
        print("正在安装锁定版本的依赖…", flush=True)
        subprocess.run(["npm", "ci", "--no-audit", "--no-fund"], cwd=APP, check=True)
        stamp.write_text(deps)
    if not build:
        return

    inputs = [*APP.glob("*.mjs"), APP / "tsconfig.json", *(APP / "app").rglob("*"),
              *(p for p in (APP / "public").glob("*") if p.name != "adapter.js"),
              PUBLIC / "index.html", PUBLIC / "data/factors.json",
              *(PUBLIC / "css").glob("*.css"), *(PUBLIC / "js").glob("*.js")]
    key = fingerprint(inputs, deps)
    built = APP / ".next/.btc-build"
    if install or not matches(built, key) or not all(
        (APP / "out" / name).is_file()
        for name in ("index.html", "adapter.js", "strategy/index.html", "mayer/index.html")
    ):
        print("正在构建新版网站…", flush=True)
        if built.exists():
            built.unlink()
        subprocess.run(["npm", "run", "build"], cwd=APP, check=True)
        built.write_text(key)
    else:
        print("已复用上次构建。", flush=True)


def main():
    sys.path.insert(0, str(APP))
    from preview import Preview
    try:
        server = ThreadingHTTPServer(("127.0.0.1", 8216), Preview)
    except OSError as exc:
        import errno
        if exc.errno != errno.EADDRINUSE:
            raise
        server = ThreadingHTTPServer(("127.0.0.1", 0), Preview)
    with server:
        prepare()
        from daily import start
        start()
        url = f"http://127.0.0.1:{server.server_port}/v2/"
        print(f"新版网站已启动　{url}\n按 Control + C 停止服务。", flush=True)
        if not os.environ.get("BTC_NO_OPEN"):
            Timer(0.4, webbrowser.open, args=(url,)).start()
        server.serve_forever()


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\n已停止。")
    except subprocess.CalledProcessError as exc:
        sys.exit(f"执行 {' '.join(exc.cmd)} 失败，请查看上方错误信息。")
