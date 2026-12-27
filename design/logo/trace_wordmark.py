# Traces wordmark-source.png into SVG paths (needs opencv-python). Run from the project root.
import cv2
# the source is transparent: the ink is where the alpha channel is solid
img = 255 - cv2.imread('design/logo/wordmark-source.png', cv2.IMREAD_UNCHANGED)[:, :, 3]
def trace(y0, y1):
    big = cv2.resize(img[y0:y1], None, fx=3, fy=3, interpolation=cv2.INTER_CUBIC)
    ink = cv2.threshold(big, 128, 255, cv2.THRESH_BINARY_INV)[1]
    cs = cv2.findContours(ink, cv2.RETR_LIST, cv2.CHAIN_APPROX_SIMPLE)[0]
    d = ''
    for c in cs:
        p = cv2.approxPolyDP(c, 1.6, True)[:, 0]
        d += 'M' + ' '.join(f'{x/3-195:.1f},{y/3+y0-230:.1f}' for x, y in p) + 'Z'
    return f'<path fill="currentColor" fill-rule="evenodd" d="{d}"/>'
WORD = trace(225, 448)
TAG = trace(472, 535)
