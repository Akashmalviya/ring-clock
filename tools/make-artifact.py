#!/usr/bin/env python3
"""Turn index.html into the fragment the Artifact tool wants (no doctype/html/head/body tags) and print the file map."""
import re, sys, os, json
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = open(os.path.join(root, 'index.html')).read()
src = re.sub(r'<!doctype html>\s*<html[^>]*>\s*<head>', '', src, flags=re.I)
src = re.sub(r'<meta name="viewport"[^>]*>\n', '', src)
src = src.replace('<title>Ring Clock</title>', '<title>Ring Clock</title>\n<meta name="claude:viewport-fit-sides" content="cover">')
src = re.sub(r'</head>\s*<body[^>]*>', '', src, flags=re.I)
src = re.sub(r'</body>\s*</html>\s*$', '', src, flags=re.I)
# the Artifact host serves .mp4 (audio-only MP4 is the same container as .m4a), not .m4a
src = src.replace('voice/${id}.m4a', 'voice/${id}.mp4').replace('sounds/${name}.m4a', 'sounds/${name}.mp4')
out = sys.argv[1]
open(out, 'w').write(src)
