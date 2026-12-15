import importlib.util
import sys

# Dump raw text runs of a page in content order (no merging) within a y-range.
# Usage: python _pdftextruns.py <pdf> <pageObjNum> <ymin> <ymax>
spec = importlib.util.spec_from_file_location('pdftext', __file__.rsplit('\\', 1)[0] + '\\_pdftext.py')
mod = importlib.util.module_from_spec(spec)
sys.argv_backup = sys.argv
sys.argv = [sys.argv[0], sys.argv[1], '']  # make the module write nothing to stdout
spec.loader.exec_module(mod)
sys.argv = sys.argv_backup
page = int(sys.argv[2])
ymin = float(sys.argv[3])
ymax = float(sys.argv[4])
runs = mod.page_runs(page)
for Y, X, sz, txt in runs:
    if ymin < Y < ymax:
        print(f'y={Y:8.2f} x={X:7.2f} sz={sz} | {txt!r}')
