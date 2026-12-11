"""Prepare the public, same-origin subset of CesiumJS 1.144.0.

Run with the path to the official Build/Cesium distribution as the argument.
The result is committed. Pages never runs this script. Changes to upstream
minification require a new review, including workers and provider defaults.
"""
import hashlib
from pathlib import Path
import re
import shutil
import sys

from validate_public import XML_NAMESPACES, check_text, check_js

DEST = Path(__file__).resolve().parents[1] / "site/maps/cesium"
SHA256 = "686f5204599c46fd0430519bf7cbb4181c4bb11851c662ceb504c87a07486502"
MODIFIED = "/* Changed for the energy atlas. Local fetch only, no remote provider defaults or inline worker bundle. */\n"
WORKERS = ("transferTypedArrayTest", "createVerticesFromHeightmap", "createGeometry",
           "combineGeometry", "createGroundPolylineGeometry", "createPolylineGeometry",
           "upsampleQuantizedTerrainMesh", "incrementallyBuildTerrainPicker")


def replace_one(text, start, end, replacement):
    if text.count(start) != 1:
        raise ValueError(f"Unexpected Cesium distribution at {start}")
    i = text.index(start)
    return text[:i] + replacement + text[text.index(end, i):]


def transport(js, worker=False):
    # Both bundles have a Resource implementation for browsers without XHR.
    # Use it unconditionally, support imagery blobs and refuse writes, outside
    # origins, redirects and credentials. Preserve the data URI decoder.
    if worker:
        feature, flag, resource, helper, url, headers, result, response = (
            "er", "co", "E", "ao", "t", "s", "o", "u")
    else:
        feature, flag, resource, helper, url, headers, result, response = (
            "mae", "SPe", "Ut", "_Pe", "e", "o", "r", "a")
    js = replace_one(js, f"var {feature}=(function(){{try{{let ", f";function {resource}(",
                     f"var {feature}=true")
    js = js.replace(f'var {flag}=typeof XMLHttpRequest>"u";', "")
    start = js.index(f"if({flag}){{{helper}(")
    call = js[js.index(helper + "(", start):js.index(";return}", start)]
    js = replace_one(js, f"if({flag}){{{helper}(", resource + "._Implementations.loadAndExecuteScript=",
                     "return " + call + "};")
    return js.replace(
        "fetch(" + url + ",{method:n,headers:" + headers + "})",
        'if(n!=="GET"||new URL(' + url + ',location.href).origin!==location.origin)'
        'return ' + result + '.reject(new Error("Local assets only"));'
        'fetch(' + url + ',{mode:"same-origin",redirect:"error",credentials:"omit"})'
    ).replace('case"text":' + result + '.resolve(' + response + '.text());',
              'case"blob":' + result + '.resolve(' + response + '.blob());break;'
              'case"text":' + result + '.resolve(' + response + '.text());')


def viewer(js):
    # Use normal module workers, so the release checks see their actual source.
    js = replace_one(js, 'globalThis.CESIUM_WORKERS=atob("', '});var KU=', "")
    # No compressed LERC rasters or Google Earth Enterprise sources. Drop the
    # embedded decoder binary and Enterprise imagery key, neither needed here.
    js = replace_one(js, r'X=y(`\0asm', '`)),he((await k(oe))', 'X=y(`')
    js = replace_one(js, 'var aze=sze(`', '`);function mu(e)', 'var aze=sze(`')
    # Mesh codecs are unused in a heightmap-only scene. Skip initialization
    # and use the standard global object without Knockout's dynamic eval.
    js = js.replace('if(typeof WebAssembly!="object")return{supported:!1}', 'return{supported:!1}')
    js = js.replace('this||(0,eval)("this")', 'globalThis')
    # The CP437 character table ends its ASCII range with a literal tilde
    # followed by an escape. Use the numeric code point for the same character.
    js = js.replace(r'{|}~\u2302', r'{|}\x7e\u2302')
    js = transport(js)
    js, count = re.subn(r'eyJ[\w-]+\.[\w-]+\.[\w-]+', '', js)
    if count != 1:
        raise ValueError("Unexpected number of ion tokens")
    js, count = re.subn(r'b_e="[^"]{289}"', 'b_e=""', js)
    if count != 1:
        raise ValueError("Unexpected ArcGIS default token")
    # Retire unused service endpoints, social autolinks and interchange format
    # identifiers. Keep attribution, license comments and DOM namespaces intact.
    def local(match):
        if match[2] in XML_NAMESPACES:
            return match[0]
        return match[1] + "about:blank" + match[1]
    js = re.sub(r'''(["'\x60])(https?://[^"'\x60\\\n]*?)\1''', local, js)
    # Normalize trailing whitespace in the bundled GLSL shader text.
    js = re.sub(r"[ \t]+\n", "\n", js)
    return (js.replace('var qEe=/^mailto:/i', 'var qEe=/(?!)/')
            .replace('return"mailto:"+this.email', 'return""')
            .replace('HOME:"/home/web_user"', 'HOME:"/"'))


def build(src):
    if hashlib.sha256((src / "Cesium.js").read_bytes()).hexdigest() != SHA256:
        raise ValueError("Expected the reviewed CesiumJS 1.144.0 distribution")
    queue = ["Cesium.js"] + [f"Workers/{name}.js" for name in WORKERS]
    seen = set()
    while queue:
        path = queue.pop()
        if path in seen:
            continue
        seen.add(path)
        js = (src / path).read_text("utf-8")
        if path == "Cesium.js":
            js = MODIFIED + viewer(js)
        else:
            queue.extend("Workers/" + name for name in re.findall(r'"\./(chunk-[\w-]+\.js)"', js))
            if path.endswith("chunk-Y7Z6CVXH.js"):
                js = MODIFIED + transport(js, worker=True)
        errors = []
        check_text(path, js, errors)
        check_js(path, js, errors)
        if errors or re.search(r'eyJ[\w-]+\.[\w-]+\.[\w-]+', js):
            raise ValueError((path, errors))
        target = DEST / path
        target.parent.mkdir(exist_ok=True, parents=True)
        target.write_text(js, encoding="utf-8", newline="\n")
    for path in ("LICENSE.md", "ThirdParty.json", "ThirdParty.extra.json",
                 *(f"Assets/IAU2006_XYS/IAU2006_XYS_{i}.json" for i in range(28)),
                 "Assets/approximateTerrainHeights.json", "Assets/Images/ion-credit.png",
                 "Assets/Images/cesium_credit.png", "Assets/Textures/moonSmall.jpg",
                 "Assets/Textures/waterNormalsSmall.jpg", "Widgets/widgets.css"):
        target = DEST / path.replace("LICENSE.md", "LICENSE.txt")
        target.parent.mkdir(exist_ok=True, parents=True)
        shutil.copyfile(src / path, target)
    print(f"Prepared {len(seen)} local scripts including workers.")


if __name__ == "__main__":
    build(Path(sys.argv[1]))
