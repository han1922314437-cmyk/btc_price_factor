"""Launch the development server from the repository root."""
import runpy
from pathlib import Path

runpy.run_path(str(Path(__file__).resolve().parent / "btc-intelligence/dev.py"), run_name="__main__")
