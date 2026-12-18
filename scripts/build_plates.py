"""Pour shipped claims into plates, and export checked claims for shipping. Standard library only.

Build: reads site/data/plates/<plate>.json and site/data/claims/<cluster>.json, then writes between
<!-- plate:ID --> and <!-- /plate:ID --> in the target page: the three zones, the table, a default static
plot, the default Reading, every source, and an inline data block with exactly the values and receipts
that plate uses. Numbers come only from claims with status verified or partly, from a model file, or from a
formula over those and the reader's settings; a row with no claim id fails the build; a partly claim must
carry a limit written for the public. Re-running changes nothing. A page's <!-- bench:ID --> rows and
data-pour elements fill from the same sources. work/site-refresh/design/PLATE-KIT.md has the usage.

Export: copies verified and partly claims from work/site-refresh/evidence/<cluster>.json into
site/data/claims/<cluster>.json with tier and schema added. Working notes stay local. It fails, and
writes nothing, on a local path, an email address, or our own prose out of house style.

  python scripts/build_plates.py                  build every plate in site/
  python scripts/build_plates.py --page ai/index.html   build one page's plates, bench rows, and figures
  python scripts/build_plates.py --site DIR       build a copy of the site's data and pages
  python scripts/build_plates.py --export-claims [CLUSTER ...] [--evidence DIR] [--out DIR]
  python scripts/build_plates.py --self-test
"""
import argparse
import ast
from decimal import ROUND_HALF_UP, Context, Decimal
from html import escape, unescape
import json
import math
import operator
import os
from pathlib import Path
import posixpath
import re
import string
import sys
import tempfile
from types import SimpleNamespace

sys.path.insert(0, str(Path(__file__).resolve().parent))
import validate_public as vp  # noqa: E402  (the release rules; it reads no PDF on import)
from pour_claim_refs import cited, load_claims, verbatim  # noqa: E402,F401  (one copy of each; other builders reach them as bp.verbatim and bp.load_claims)
import plate_countdown as countdown  # noqa: E402  (the countdown kind, in its own module)

EVIDENCE = vp.ROOT / "work" / "site-refresh" / "evidence"
# The keys a shipped claim carries; any other evidence-file field (today note and recheck, working notes and check logs) stays local, and a public limit travels as "limit".
CLAIM_KEYS = {
    "accounting", "as_of", "basis", "boundary", "date", "date_us", "derived", "entity", "fiscal_period", "high", "id", "layer", "layers", "limit", "low", "metric", "quote", "quote_price",
    "segment", "segments", "series", "series_after_last_fiscal_year", "series_annual", "series_cover_date_market_cap", "series_fiscal_year_ends", "series_ml", "source", "source_price",
    "stages", "status", "type_id", "unit", "value", "xbrl_tags", "year",
}
# Our own arithmetic with no source quote (ec-055, ec-056), and the one Tribally owned facility the owner has not yet worded (lf-059, lf-070, lf-071, sf-053, sf-054).
HELD_BACK = {"ec-055", "ec-056", "lf-059", "lf-070", "lf-071", "sf-053", "sf-054"}
HOUSE_WORDS = re.compile(r"\b(?:tribes?|tribal|indigenous|[iI]ntertribal|treat(?:y|ies))\b")
LINE_KINDS = {"lines", "multiples"}
RULER_KINDS = {"ladder", "bars"}
PLOT_KINDS = LINE_KINDS | RULER_KINDS | {"instrument", "matrix", "meter", "countdown"}  # a meter is a ruler of stacked parts on a fixed scale; a countdown, dated rows on 24 months (docs/PLATE-KIT.md)
BINARY = {ast.Add: operator.add, ast.Sub: operator.sub, ast.Mult: operator.mul, ast.Div: operator.truediv}
CALLS = {"min", "max", "ifblank"}
# Digits our own sentences may type: years, dates, resolution numbers, and names like CO2, GPT-5, or Scope 2. shortcut: a bare
# quantity shaped like a year ("2000 MW") passes; the house style groups thousands, so it would read "2,000" and fail.
TITLE_WARN = 120  # one clause and one figure pair; a warning, since a budget should not block
NAMED_DIGITS = re.compile(r"#\d{4}-\d{3}|\b\d{2}/\d{2}/\d{4}\b|\b\d{2}/\d{4}\b|\b(?:19|20)\d{2}\b|\b[A-Za-z][A-Za-z-]*\d[\w.]*|\bScope \d\b")
BENCH = re.compile(r"<!-- bench:(?P<id>[a-z0-9-]+) -->")
POURABLE = re.compile(r'<(?P<tag>[a-z][a-z0-9]*)(?P<attrs>[^<>]*\sdata-pour="(?P<id>[^"]+)"[^<>]*)>[^<]*</(?P=tag)>')
NO_MEASUREMENT = "No public measurement"
VALUE_WITH_RANGE = re.compile(r"^(\S+) (\([^)]*\))(?: (.+))?$")
NOT_COUNTED = "Not counted at this boundary"
NO_FIGURE = "no figure"  # in a pair's cell, where a year holds only one of the two
PAIR_SIDES = ("is-a", "is-b")
NAME_INSIDE = 0.42  # a pair bar this long holds its own name; a shorter one has it beside its end (plate.js has the same number)
EVIDENCE_LABEL = {
    "agency": "Agency figure", "filing": "Company filing", "company-report": "Company-reported figure",
    "peer-reviewed": "Peer-reviewed study", "preprint": "Preprint, not peer reviewed", "press": "Press report",
    "model": "Modeled estimate", "blog": "Blog post",
}
MODELED_IN = {"company-report": "a company report"}  # the kind the key names for a filled mark; a filing's hollow rows are the page's arithmetic on it, not its model


class BuildError(Exception):
    pass


# Export ---------------------------------------------------------------------------------------------

def export_claims(evidence=EVIDENCE, out=vp.SITE / "data" / "claims", clusters=None):
    """Writes one claims file per cluster, or raises BuildError listing every problem and writes nothing."""
    evidence, out = Path(evidence), Path(out)
    names = clusters or sorted(p.stem for p in evidence.glob("*.json") if is_cluster(p))
    errors, shipped, seen = [], {}, {}
    limits_file = evidence / "claim-limits.json"  # public limit sentences kept apart, so a claim's working notes stay local
    limits = json.loads(limits_file.read_text(encoding="utf-8"))["limits"] if limits_file.is_file() else {}
    for name in names:
        if not (evidence / f"{name}.json").is_file():
            raise BuildError(f"no evidence file for cluster {name}")
        source = json.loads((evidence / f"{name}.json").read_text(encoding="utf-8"))
        data = {"schema": 1, "tier": "T0", "cluster": name, "claims": [
            {k: v for k, v in {**({"limit": limits[claim["id"]]} if claim.get("status") == "partly" and claim["id"] in limits else {}), **claim}.items() if k in CLAIM_KEYS}
            for claim in source["claims"] if claim.get("status") in vp.CLAIM_STATUS and claim["id"] not in HELD_BACK
        ]}
        rel = f"data/claims/{name}.json"
        vp.check_claim_file(data, rel, seen, errors)
        text = json.dumps(data, ensure_ascii=False, indent=1) + "\n"
        vp.check_text(rel, text, errors)
        for claim in data["claims"]:
            for prose in vp.our_prose(claim):
                if vp.EM_DASH.search(prose):
                    errors.append(f"{rel} claim '{claim['id']}': em dash in our own prose: {prose[:80]}")
                if HOUSE_WORDS.search(vp.HTTPS_URL.sub(" ", prose)):
                    errors.append(f"{rel} claim '{claim['id']}': lowercase house-style word in our own prose: {prose[:80]}")
        shipped[name] = text
    if errors:
        raise BuildError("; ".join(errors))
    out.mkdir(parents=True, exist_ok=True)
    for name, text in shipped.items():
        tmp = out / f"{name}.json.tmp"  # same folder, so os.replace is atomic; an interrupted export never leaves half a file
        tmp.write_bytes(text.encode("utf-8"))
        os.replace(tmp, out / f"{name}.json")
    return {name: len(json.loads(text)["claims"]) for name, text in shipped.items()}


def is_cluster(path):
    data = json.loads(path.read_text(encoding="utf-8"))
    return isinstance(data, dict) and data.get("cluster") == path.stem and isinstance(data.get("claims"), list)


# Words and numbers ----------------------------------------------------------------------------------

def inline_json(data):
    text = json.dumps(data, ensure_ascii=True, separators=(",", ":"))
    return text.replace("<", "\\u003c").replace("--", "-\\u002d")


def number(value):
    """As the claim states it: grouped, with no invented precision."""
    return f"{int(value):,}" if float(value).is_integer() else format(Decimal(str(value)), ",f")


OPEN_WORDS = {"over": "over"}  # a row's "open": the word for a figure with only a floor, where its source says "over" (conductor decision 1, ru-121); plate.js textOf is the twin


def value_text(value, low, high, plus=False, open_word="at least"):
    def n(v):
        return f"+{number(v)}" if plus and v > 0 else number(v)
    if value is not None:
        return f"{n(value)} ({n(low)} to {n(high)})" if low is not None and high is not None else n(value)
    if low is not None and high is not None:
        return n(low) if low == high else f"{n(low)} to {n(high)}"
    if low is not None:
        return f"{open_word} {n(low)}"
    return f"up to {n(high)}" if high is not None else None


def us_date(text):
    if not text:
        return "undated"
    match = re.fullmatch(r"(\d{4})-(\d{2})(?:-(\d{2}))?", str(text))
    if not match:
        return str(text)
    return f"{match[2]}/{match[3]}/{match[1]}" if match[3] else f"{match[2]}/{match[1]}"


def sentence(text):
    text = str(text or "").strip()
    return text if not text or text[-1] in ".!?" else f"{text}."


def compact(record):
    return {k: v for k, v in record.items() if v is not None}


def nice_step(span, count=5):
    raw = span / count
    mag = 10 ** math.floor(math.log10(raw))
    norm = raw / mag
    return (1 if norm <= 1 else 2 if norm <= 2 else 5 if norm <= 5 else 10) * mag


def nice_ticks(lo, hi, count=5):
    step = nice_step(hi - lo, count)
    first = math.ceil(lo / step)
    return [round(i * step, 10) for i in range(first, math.floor((hi + step / 1e6) / step) + 1)]


def nice_domain(numbers, cap=None):
    """A domain from zero, or around zero, to a round number. cap: the most the end may be over the data (1.25 for bars, energy-06), reached with finer steps."""
    def ceiling(v, count=5):
        if v <= 0:
            return 0
        step = nice_step(v, count)
        return round(math.ceil(v / step) * step, 10)

    def end(v):
        out = ceiling(v)
        for count in (10, 20):
            if not cap or out <= cap * v:
                break
            out = ceiling(v, count)
        return out
    return [-end(-min(numbers)), end(max(numbers))] if min(numbers) < 0 else [0, end(max(numbers)) or 1]


def tick_text(value, top):
    if top < 1e4:
        return number(value)
    for size, suffix in ((1e12, "T"), (1e9, "B"), (1e6, "M"), (1e3, "K")):
        if abs(value) >= size:
            return f"{value / size:.1f}".removesuffix(".0") + suffix
    return f"{value:g}"


def own_text(plate, field, text):
    if vp.EM_DASH.search(str(text)):
        raise BuildError(f"plate {plate}: em dash in {field}; our own prose keeps the house style")
    return str(text)


def fill(plate, field, template, fields):
    """Fills a sentence of ours. Its numbers must arrive through placeholders, so they come from claims."""
    own_text(plate, field, template)
    formatter = string.Formatter()
    try:
        parsed = list(formatter.parse(template))
        literals = [literal for literal, *_ in parsed]
        # A bare row id names the whole row, which prints as a Python dict (home critic 1): name one of its fields, as {region[text]}.
        whole = next((name for _, name, *_ in parsed if name and type(formatter.get_field(name, (), fields)[0]) is dict), None)
        text = template.format_map(fields)
    except (KeyError, IndexError, ValueError, TypeError, AttributeError) as error:
        raise BuildError(f"plate {plate}: {field} has a bad placeholder: {error!r}") from error
    if whole:
        raise BuildError(f"plate {plate}: {field} names {{{whole}}}, a whole row, which would print as its record; name one of its fields, as {{{whole}[text]}}")
    if any(re.search(r"\d", NAMED_DIGITS.sub(" ", literal)) for literal in literals):
        raise BuildError(f"plate {plate}: {field} writes a number in its own words; use a placeholder so it comes from a claim")
    return text


# Formulas: the same small grammar in plate.js ---------------------------------------------------------

def evaluate(expr, env):
    """Numbers, names (dots reach into a model branch), + - * / ( ), min, max, ifblank. A blank input gives a blank."""
    def walk(node):
        if isinstance(node, ast.Constant) and type(node.value) in (int, float):
            return node.value
        if isinstance(node, (ast.Name, ast.Attribute)):
            value = vp.lookup(env, dotted(node))
            if value is not None and (isinstance(value, (bool, str, dict, list))):
                raise ValueError(f"{dotted(node)} is not one number")
            return value
        if isinstance(node, ast.UnaryOp) and isinstance(node.op, ast.USub):
            value = walk(node.operand)
            return None if value is None else -value
        if isinstance(node, ast.BinOp) and type(node.op) in BINARY:
            left, right = walk(node.left), walk(node.right)
            if left is None or right is None or (isinstance(node.op, ast.Div) and right == 0):
                return None
            return BINARY[type(node.op)](left, right)
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id in CALLS and not node.keywords:
            args = [walk(arg) for arg in node.args]
            if node.func.id == "ifblank":
                return next((arg for arg in args if arg is not None), None)
            return None if None in args else (min if node.func.id == "min" else max)(args)
        raise ValueError(f"cannot read {ast.dump(node)[:60]}")

    def dotted(node):
        return node.id if isinstance(node, ast.Name) else f"{dotted(node.value)}.{node.attr}"

    return walk(ast.parse(str(expr), mode="eval").body)


def names_in(expr):
    return {n.id for n in ast.walk(ast.parse(str(expr), mode="eval")) if isinstance(n, ast.Name)} - CALLS


def calc(plate, where, expr, env):
    try:
        return evaluate(expr, env)
    except (SyntaxError, ValueError, KeyError, TypeError) as error:
        raise BuildError(f"plate {plate}: {where}: bad formula {expr!r}: {error!r}") from error


def rounded(value, digits=None):
    """As plate.js rounds a computed figure: two significant figures, three at 99.5 and up, or a row's own digits; an exact tie goes up as toPrecision does, so 202.5 prints 203 with and without scripts."""
    return None if value is None else float(Context(prec=digits or (3 if abs(value) >= 99.5 else 2), rounding=ROUND_HALF_UP).create_decimal(value))


class Fig(float):
    """A number in a sentence: grouped as claims are, or by a format spec such as {x:.0f}."""
    def __format__(self, spec):
        return float.__format__(self, spec) if spec else number(float(self))


class Branch(dict):
    """A claim or a model branch in a sentence: numbers read as figures, and a year works as an index."""
    def __getitem__(self, key):
        value = super().__getitem__(str(key))
        if isinstance(value, dict):
            return Branch(value)
        return Fig(value) if isinstance(value, (int, float)) and not isinstance(value, bool) else value


class ClaimView:
    """{c[fp-001][display]} in a sentence. Each claim read this way joins the plate's receipts."""
    def __init__(self, claims, units):
        self.claims, self.units, self.used = claims, units or {}, set()

    def __getitem__(self, claim_id):
        claim = self.claims[claim_id]
        self.used.add(claim_id)
        text = value_text(claim.get("value"), claim.get("low"), claim.get("high")) or ""
        unit = self.units.get(claim.get("unit"), claim.get("unit") or "")
        return Branch({**claim, "text": text, "unit": unit, "display": f"{text} {unit}".strip()})


class Live:
    """A name plate.js fills when a setting moves, kept as a placeholder in the template it gets."""
    def __init__(self, name):
        self.name = name

    def __getitem__(self, part):
        return Live(f"{self.name}[{part}]")

    def __format__(self, spec):
        return f"{{{self.name}:{spec}}}" if spec else f"{{{self.name}}}"


def template_names(template):
    return {name.split("[")[0].split(".")[0] for _, name, *_ in string.Formatter().parse(template) if name}


VARIANTS = {"face", "lead", "repeater", "strip", "atlas"}  # docs/PLATE-KIT.md; plate.js reads the variant from where a plate sits unless its definition names one
ROW_FIELDS = {"label", "display", "text", "value", "low", "high", "unit", "year", "series", "tag", "end", "column", "panel", "band_low", "band_high"}
PLACEHOLDER = re.compile(r"([\w-]+)((?:\[[\w-]+\])*)")


def check_state_template(ctx, field, template, keys, own_fields, formula_ids):
    """The figure rule for a title or an answer that follows the plate's state: each placeholder names a row field, a setting, a row by its id (its figure, or
    one of its fields), or an input with a claim or model source. So every figure it prints is one the plate prints at that state, with that state's evidence,
    and it takes no claim mark. plate.js fills the same template from the selected row. Returns the template."""
    own_text(ctx.plate, field, template)
    controls = {c["name"] for c in ctx.defn.get("controls") or []}
    fields = ROW_FIELDS | own_fields
    try:
        names = [name for _, name, _, _ in string.Formatter().parse(template) if name is not None]
    except ValueError as error:
        raise BuildError(f"plate {ctx.plate}: {field} has a bad placeholder: {error}") from error
    for name in names:
        match = PLACEHOLDER.fullmatch(name)
        base, parts = (match[1], re.findall(r"\[([\w-]+)\]", match[2])) if match else (name, None)
        good = match and (
            (base in controls and not parts) or base in ctx.sources or (base in fields and not parts)
            or (base in keys and (not parts or (len(parts) == 1 and parts[0] in fields))) or (base in formula_ids and not parts))
        if not good:
            raise BuildError(f"plate {ctx.plate}: {field} names {{{name}}}, which is not a row field, a setting, a row, or an input with a claim or model source; "
                             "a title or an answer prints only figures the plate prints at that state")
    if re.search(r"\d", NAMED_DIGITS.sub(" ", "".join(literal for literal, *_ in string.Formatter().parse(template)))):
        raise BuildError(f"plate {ctx.plate}: {field} writes a number in its own words; use a placeholder so it comes from the plate's state")
    return template


class RowWords(dict):
    """A row in a title or an answer: {amw} prints its figure as the plate prints it, {amw[text]} one of its fields."""
    def __init__(self, words, figure):
        super().__init__(words)
        self.figure = figure

    def __format__(self, spec):
        return "" if self.figure is None else format(self.figure, spec)


def state_context(lead, env_words, by_key, rows):
    """What a title or an answer can say at the defaults: the lead row's fields, the settings' words (a setting named boundary outranks the boundary sentence),
    the inputs, and each row by its id, rounded as plate.js prints it."""
    def figure(r):
        v = r["value"] if r["value"] is not None else r["low"]
        return None if v is None else Fig(rounded(v, r.get("digits")) if r.get("f") else v)
    words = {k: Fig(v) if isinstance(v, (int, float)) and not isinstance(v, bool) else v for k, v in env_words.items()}  # a typed setting groups its thousands, as plate.js prints it
    return {**lead, **words, **{k: RowWords(by_key.get(k, {}), figure(r)) for k, r in rows.items()}}


# Rows -----------------------------------------------------------------------------------------------

def read_points(plate, name, claim, field):
    """A claim's own series: {year: value}, or a list of periods with an end date and one number. Gives (year, value, end)."""
    raw = claim.get(field)
    if isinstance(raw, dict):
        points = [(x, v, None) for x, v in raw.items()]
    elif isinstance(raw, list):
        points = [(item.get("end", "")[:4], next((v for v in item.values() if isinstance(v, (int, float))), None), item.get("end")) for item in raw]
    else:
        raise BuildError(f"plate {plate}: row '{name}': claim {claim['id']} has no series {field}")
    if not all(re.fullmatch(r"\d{4}", str(x)) and isinstance(v, (int, float)) for x, v, _ in points):
        raise BuildError(f"plate {plate}: row '{name}': {claim['id']}.{field} is not a series of years and numbers")
    return [(int(x), v, end) for x, v, end in points]


def usable(ctx, name, claim_id):
    if claim_id not in ctx.claims:
        raise BuildError(f"plate {ctx.plate}: row '{name}' names unknown claim {claim_id}")
    claim = ctx.claims[claim_id]
    if claim.get("status") not in vp.CLAIM_STATUS:
        raise BuildError(f"plate {ctx.plate}: row '{name}': claim {claim_id} has status {claim.get('status')!r}; only verified or partly may ship")
    return claim


def limit_of(ctx, name, claim, spec=None):
    limit = ((spec or {}).get("limit") or (ctx.defn.get("limits") or {}).get(claim["id"]) or claim.get("limit") or "").strip() or None
    if claim["status"] == "partly" and not limit:
        raise BuildError(f"plate {ctx.plate}: row '{name}': claim {claim['id']} is partly verified, so its limit must reach the page; "
                         "write one public sentence as the row's limit (the claim's note in the evidence file says what it is)")
    return limit


def row_extras(ctx, spec):
    extra = {key: spec[key] for key in ("group", "panel", "tag", "dx", "show", "slug", "off_scale") if spec.get(key) is not None}
    for key in ("note", "equation", "detail"):
        if spec.get(key):
            extra[key] = own_text(ctx.plate, key, spec[key])
    return extra


def row_key(ctx, spec, name):
    key = spec.get("id")
    if not (isinstance(key, str) and vp.SLUG.fullmatch(key)):
        raise BuildError(f"plate {ctx.plate}: row '{name}' needs an id in kebab case")
    if not spec.get("label"):
        raise BuildError(f"plate {ctx.plate}: row '{key}' needs a label")
    return key


def claim_rows(ctx, spec, stop, claim, key=None):
    """One row of the data block for each number the spec takes from this claim."""
    plate, plot, kind = ctx.plate, ctx.plot, ctx.plot["type"]
    name = spec.get("label") or spec.get("series") or spec.get("id") or "?"
    limit = limit_of(ctx, name, claim, spec)
    unit = claim.get("unit") if claim.get("unit") not in (None, "none") else ""
    unit = (plot.get("units") or {}).get(unit, unit)
    if spec.get("open") is not None and spec["open"] not in OPEN_WORDS:
        raise BuildError(f"plate {plate}: row '{name}': open must be one of {sorted(OPEN_WORDS)}, the word the source uses for a figure with only a floor")
    open_word = OPEN_WORDS.get(spec.get("open"), "at least")
    base = compact({"claim": claim["id"], "when": stop, "limit": limit if claim["status"] == "partly" else None, "open": spec.get("open"), **row_extras(ctx, spec)})
    if isinstance(base.get("tag"), dict):  # a row's own words can follow the stop, as its claim does
        base["tag"] = base["tag"].get(stop)
    gap = spec.get("gap") or NO_MEASUREMENT
    projected = bool(spec.get("projected") or plot.get("projected"))
    modeled = spec.get("modeled", claim["source"].get("kind") == "model") or projected
    sign = -1 if spec.get("negate") else 1
    low, high = claim.get("low"), claim.get("high")
    if spec.get("range") is False:
        low, high = None, None
    elif spec.get("range_from"):
        other = usable(ctx, name, spec["range_from"])
        low, high = other.get("low"), other.get("high")
    own = claim.get("value")
    if spec.get("take"):  # one end of a claim's range as a series of its own (dc-pnw-load's low and high inputs)
        if spec["take"] not in ("low", "high") or claim.get(spec["take"]) is None:
            raise BuildError(f"plate {plate}: row '{name}': take must be low or high, a figure claim {claim['id']} holds")
        own, low, high = claim[spec["take"]], None, None
    if spec.get("floor"):  # a source's "at least N" recorded as a value: printed and drawn as a floor, never as exact (C9)
        own, low, high = None, own, None
    if sign < 0:
        low, high = (-high if high is not None else None), (-low if low is not None else None)
    factor = None
    if spec.get("convert"):
        if not claim.get("derived"):
            raise BuildError(f"plate {plate}: row '{name}': a conversion needs its arithmetic on the receipt; claim {claim['id']} has no derived text")
        factor, unit = spec["convert"]["times"], spec["convert"]["to"]

    def row(key, value, low, high, year, extra):
        value = -value if sign < 0 and value is not None else value
        if factor:
            value, low, high = [None if v is None else v * factor for v in (value, low, high)]
            digits = spec.get("digits", 4)
            text = value_text(rounded(value, digits), rounded(low, digits), rounded(high, digits), plot.get("signed"), open_word)
        else:
            text = value_text(value, low, high, plot.get("signed"), open_word)
        return {**extra, "key": key, **base, "value": value, "low": low, "high": high, "year": year, "text": text, "unit": unit, "converted": factor,
                "display": f"{text} {unit}".strip() if text else gap, "hollow": modeled or None, "negated": sign < 0 or None, "projected": (projected and kind not in LINE_KINDS) or None}

    if kind in LINE_KINDS:
        series = spec.get("series")
        if not series:
            raise BuildError(f"plate {plate}: a {kind} row needs a series name (claim {claim['id']})")
        points = read_points(plate, series, claim, spec["points"]) if spec.get("points") else [(spec.get("x", claim.get("year")), own, None)]
        low_high = (None, None) if spec.get("points") else (low, high)
        out = []
        for x, value, end in points:
            if not isinstance(x, int):
                raise BuildError(f"plate {plate}: row '{series}': claim {claim['id']} has no year to plot")
            at_x = plot.get("projected_from") is not None and x >= plot["projected_from"]
            point_key = str(x)
            if plot.get("select") == "point":
                point_key = f"{row_key(ctx, {**spec, 'label': series}, series)}{f'-{x}' if spec.get('points') else ''}"
            made = row(point_key, value, *low_high, x, {"series": own_text(plate, "series", series), "label": series, "x": x, "end": us_date(end) if end else None, "projected": at_x or None})
            made["projected"] = at_x or None
            if at_x:
                made["hollow"] = True
            out.append(made)
        return out
    key = key or row_key(ctx, spec, name)
    value, year, extra = own, claim.get("year"), {"label": own_text(plate, "label", spec["label"])}
    if spec.get("series"):
        extra["series"] = own_text(plate, "series", spec["series"])
    if spec.get("points"):
        points = read_points(plate, name, claim, spec["points"])
        chosen = points[-1] if stop in (None, "latest") else next((p for p in points if str(p[0]) == str(stop)), None)
        if chosen is None:
            return []
        year, value, end = chosen
        low, high = None, None
        extra["end"] = us_date(end) if end else None
    return [row(key, value, low, high, year, extra)]


def spark_rows(ctx, spec):
    """A small trend as one row: points from several claims, or from one claim's series."""
    name = spec.get("label") or "?"
    key = row_key(ctx, spec, name)
    if isinstance(spec["spark"], str):
        claim = usable(ctx, name, spec.get("claim"))
        points = [(x, v) for x, v, _ in read_points(ctx.plate, name, claim, spec["spark"])]
        ids = [claim["id"]]
    else:
        ids = spec["spark"]
        claims = [usable(ctx, name, claim_id) for claim_id in ids]
        points = sorted((c["year"], c["value"]) for c in claims)
        claim = claims[-1]
    made = claim_rows(ctx, {k: v for k, v in spec.items() if k != "points"}, None, claim, key)[0]
    unit = made["unit"]
    made.update(value=points[-1][1], year=points[-1][0], spark=points, text=f"{number(points[0][1])} to {number(points[-1][1])}",
                display=f"{number(points[0][1])} to {number(points[-1][1])} {unit}, {points[0][0]} to {points[-1][0]}", cites=[c for c in ids if c != claim["id"]])
    return [made]


def figure_rows(ctx, spec, stop, figures, key):
    """Several claim figures under one key: a matrix cell, or a context row of an instrument."""
    out = []
    for figure in figures:
        name = spec.get("label") or key
        claim = usable(ctx, name, figure.get("claim"))
        made = claim_rows(ctx, {**spec, **figure, "label": spec.get("label") or key}, stop, claim, key)
        for r in made:
            words = figure.get("say") or "{display}"
            before, _, after = words.partition("{display}")
            r.update(before=fill(ctx.plate, "say", before, {"year": r["year"] or ""}) or None, after=fill(ctx.plate, "say", after, {"year": r["year"] or ""}) or None)
            r["display"] = f'{r.get("before") or ""}{r["display"]}{r.get("after") or ""}'
            if figure.get("name"):
                r["series"] = own_text(ctx.plate, "name", figure["name"])
        out += made
    return out


def matrix_rows(ctx):
    columns = ctx.plot.get("columns") or []
    if not columns:
        raise BuildError(f"plate {ctx.plate}: a matrix needs plot.columns, each with an id and a label")
    rows = []
    for spec in ctx.defn.get("rows") or []:
        label = row_key(ctx, spec, spec.get("label") or spec.get("id") or "?") and spec["label"]
        for column in columns:
            cell = (spec.get("cells") or {}).get(column["id"])
            key = f'{spec["id"]}--{column["id"]}'
            if cell is None or isinstance(cell, str):
                if {"value", "low", "high"} & set(spec):
                    raise BuildError(f"plate {ctx.plate}: row '{label}' states a number; numbers come only from claims")
                rows.append({"key": key, "label": own_text(ctx.plate, "label", label), "column": column["label"], "words": True, "unit": "", "value": None, "low": None, "high": None, "year": None,
                             "text": None, "display": own_text(ctx.plate, "words", cell or NO_MEASUREMENT)})
                continue
            figures = cell if isinstance(cell, list) else [cell]
            for r in figure_rows(ctx, {"id": spec["id"], "label": label}, None, figures, key):
                r["column"] = column["label"]
                rows.append(r)
    if not rows:
        raise BuildError(f"plate {ctx.plate}: has no rows")
    return rows


def computed_rows(ctx, spec, name):
    """A row whose numbers come from a printed formula. plate.js runs the same formula when a setting moves."""
    key = row_key(ctx, spec, name)
    formula = spec["formula"]
    choices = {None: formula}
    if not {"value", "low", "high"} & set(formula):
        if set(formula) != ctx.stops:
            raise BuildError(f"plate {ctx.plate}: row '{name}' must give a formula for every stop of {ctx.defn.get('by')} (use null for none): {sorted(ctx.stops)}")
        choices = formula
    plus = ctx.plot.get("signed")
    digits = spec.get("digits")
    out, names = [], set()
    for stop, parts in choices.items():
        if not parts:
            continue
        exprs = {part: parts[part] for part in ("value", "low", "high") if parts.get(part)}
        names |= {n for expr in exprs.values() for n in names_in(expr)}
        showing = all(control_stop(ctx.defn, control) == wanted for control, wanted in (spec.get("show") or {}).items())
        values = {part: calc(ctx.plate, f"row '{name}'", expr, ctx.env) if showing else None for part, expr in exprs.items()}
        value, low, high = values.get("value"), values.get("low"), values.get("high")
        text = value_text(rounded(value, digits), rounded(low, digits), rounded(high, digits), plus)
        unit = own_text(ctx.plate, "unit", spec.get("unit", ""))
        out.append({"key": key, "label": own_text(ctx.plate, "label", spec["label"]), "f": exprs, "digits": digits, "when": stop, "value": value, "low": low, "high": high,
                    "year": None, "text": text, "unit": unit, "display": f"{text} {unit}".strip() if text else spec.get("gap") or ctx.defn.get("not_counted") or NOT_COUNTED,
                    "gap": spec.get("gap"), "hollow": spec.get("modeled", True) or None, "projected": bool(spec.get("projected") or ctx.plot.get("projected")) or None, **row_extras(ctx, spec)})
        if stop is None or stop == default_stop(ctx.defn):
            ctx.env[key] = value if value is not None else low
            ctx.env[f"{key}_low"], ctx.env[f"{key}_high"] = low, high
    cited = [c for n in sorted(names) for c in ctx.cites.get(n, [])]
    ctx.cites[key] = cited
    if not cited and not spec.get("cites") and not names <= ctx.reader:
        raise BuildError(f"plate {ctx.plate}: row '{name}' has no claim id; list the claims behind its formula in cites")
    if not cited and not spec.get("cites"):
        ctx.reader.add(key)
    for r in out:
        r["cites"] = list(dict.fromkeys(cited))
    return out


def check_fields(ctx, spec, name, members):
    """A pair's projection against what came after: the later value minus the projection, and that as a percent of the later value. check is
    "level" (both from the two numbers), "growth" (no percent, since a rate near zero makes the ratio meaningless), or {"diff": claim, "ape": claim}."""
    check = spec["check"]
    before, after = (Decimal(str(row["value"])) for row in members)
    diff = after - before
    if isinstance(check, dict):
        named = Decimal(str(usable(ctx, name, check["diff"])["value"]))
        if named != diff:
            raise BuildError(f"plate {ctx.plate}: row '{name}': claim {check['diff']} says {named}, but the pair differs by {diff}")
        error = f'{number(usable(ctx, name, check["ape"])["value"])} percent'
    elif check == "level":
        error = f'{(abs(diff) / after * 100).quantize(Decimal("0.01"), ROUND_HALF_UP)} percent'
    elif check == "growth":
        error = "not computed"
    else:
        raise BuildError(f"plate {ctx.plate}: row '{name}': check must be level, growth, or a diff and an ape claim")
    signed, unit = format(diff, "+,f"), "percentage points" if check == "growth" else members[0]["unit"]
    members[0]["fields"] = {"diff": signed, "diff_unit": unit, "ran": "high" if diff < 0 else "low", "cell": f'{signed} {"points" if check == "growth" else unit}', "error": error}


def segment_parts(ctx, spec, name):
    """The parts of a row, for a thin segmented bar in the detail panel."""
    parts = []
    for part in spec.get("segments") or []:
        parts.append(compact({"label": own_text(ctx.plate, "segment label", part["label"]), "f": part["value"], "value": calc(ctx.plate, f"row '{name}' segment", part["value"], ctx.env),
                              "hollow": part.get("modeled") or None, "word": part.get("word") or None, "at": part.get("at")}))
    return parts


def expand_rows(ctx):
    plate, defn = ctx.plate, ctx.defn
    rows = []
    stops_list = [option["value"] for c in defn.get("controls") or [] if c.get("name") == defn.get("by") for option in c["options"]]
    for spec in defn.get("rows") or []:
        name = spec.get("label") or spec.get("series") or spec.get("id") or "?"
        if {"value", "low", "high"} & set(spec):
            raise BuildError(f"plate {plate}: row '{name}' states a number; numbers come only from claims")
        if spec.get("formula") is not None:
            made = computed_rows(ctx, spec, name)
        elif spec.get("spark"):
            made = spark_rows(ctx, spec)
        elif spec.get("figures"):
            made = figure_rows(ctx, spec, None, spec["figures"], row_key(ctx, spec, name))
        elif spec.get("pair"):
            made = []
            # A pair reads a series at each stop, or names its claims per stop (null: a ghost there), or stands at every stop.
            follows = any(member.get("points") or "claims" in member for member in spec["pair"])
            for stop in (stops_list if follows else None) or [None]:
                members = []
                for member in spec["pair"]:
                    claim_id = member["claims"].get(stop) if "claims" in member else member.get("claim")
                    if claim_id or "claims" not in member:
                        members += claim_rows(ctx, {**spec, **member, "series": member["name"], "slug": member.get("id")}, stop, usable(ctx, name, claim_id), row_key(ctx, spec, name))
                if spec.get("check") and len(members) == 2:
                    check_fields(ctx, spec, name, members)
                    members[1].pop("tag", None)  # a row's words name the projection; what came after has no edition
                made += members
        elif spec.get("points") and stops_list and ctx.plot["type"] in RULER_KINDS:
            claim = usable(ctx, name, spec.get("claim"))
            made = [r for stop in stops_list for r in claim_rows(ctx, spec, stop, claim)]
        else:
            if "claims" in spec and not defn.get("by"):
                raise BuildError(f"plate {plate}: row '{name}' lists claims by setting, but the plate has no by control")
            if "claims" in spec and set(spec["claims"]) != ctx.stops:
                raise BuildError(f"plate {plate}: row '{name}' must name every stop of {defn['by']} (use null for none): {sorted(ctx.stops)}")
            choices = spec["claims"] if "claims" in spec else {None: spec.get("claim")}
            if not any(choices.values()):
                raise BuildError(f"plate {plate}: row '{name}' has no claim id")
            made = []
            for stop, claim_id in choices.items():
                if claim_id:
                    made += claim_rows(ctx, spec, stop, usable(ctx, name, claim_id))
        extra = [usable(ctx, name, c)["id"] for c in spec.get("cites") or []]
        if spec.get("range_from"):
            extra.append(spec["range_from"])
        if isinstance(spec.get("check"), dict):
            extra += spec["check"].values()
        parts = segment_parts(ctx, spec, name)
        for r in made:
            cites = list(dict.fromkeys([*(r.get("cites") or []), *extra]))
            r["cites"] = [c for c in cites if c != r.get("claim")] or None
            if parts:
                r["segments"] = parts
        rows += made
    if not rows:
        raise BuildError(f"plate {plate}: has no rows")
    seen = set()
    for row in rows:
        mark = (row.get("series"), row["key"], row.get("when"), row.get("panel"))
        if mark in seen:
            raise BuildError(f"plate {plate}: two rows for {row.get('series') or ''} {row['key']} at one setting")
        seen.add(mark)
    if ctx.plot["type"] in LINE_KINDS:
        order = {name: i for i, name in enumerate(dict.fromkeys(r["series"] for r in rows))}
        panels = {name: i for i, name in enumerate(dict.fromkeys(r.get("panel") for r in rows))}
        rows.sort(key=lambda r: (panels[r.get("panel")], order[r["series"]], r["x"]))  # series as the plate lists them, each in year order
    return rows


def stops_of(defn):
    if not defn.get("by"):
        return set()
    for control in defn.get("controls") or []:
        if control.get("name") == defn["by"] and control.get("type") == "segmented":
            return {option["value"] for option in control["options"]}
    raise BuildError(f"plate {defn['id']}: by names {defn['by']!r}, which is not a segmented control")


def control_default(control):
    if control.get("type") == "number":
        return control.get("default")
    return control.get("default", control["options"][0]["value"] if control.get("type") == "segmented" else control.get("min"))


def control_stop(defn, name):
    for control in defn.get("controls") or []:
        if control.get("name") == name:
            return control_default(control)
    raise BuildError(f"plate {defn['id']}: names control {name!r}, which the plate does not have")


def check_control(plate, control):
    if not control.get("name") or not control.get("label"):
        raise BuildError(f"plate {plate}: every control needs a name and a label")
    if control.get("type") in ("range", "number") and not {"min", "max"} <= set(control):
        raise BuildError(f"plate {plate}: control {control['name']} needs min and max")
    default = control_default(control)
    if control.get("type") == "segmented":
        good = default in {option["value"] for option in control["options"]}
    elif control.get("type") == "number" and default is None:
        good = True
    elif control.get("type") in ("range", "number"):
        steps = (default - control["min"]) / control.get("step", 1)
        good = control["min"] <= default <= control["max"] and (float(round(steps, 9)).is_integer() or default in (control.get("presets") or []))
    else:
        raise BuildError(f"plate {plate}: unknown control type {control.get('type')!r}")
    if not good:
        raise BuildError(f"plate {plate}: control {control.get('name')} has a default off its stops: {default!r}")


def default_stop(defn):
    for control in defn.get("controls") or []:
        if control.get("name") == defn.get("by"):
            return control_default(control)
    return None


def plate_env(ctx, models):
    """Named numbers for formulas and sentences: from a claim, from a model's file, and from the settings at their defaults."""
    defn, plate, env = ctx.defn, ctx.plate, ctx.env
    for name, spec in (defn.get("inputs") or {}).items():
        if not re.fullmatch(r"[A-Za-z_]\w*", name):
            raise BuildError(f"plate {plate}: input name {name!r} must be one word")
        if spec.get("claim"):
            claim = usable(ctx, f"input {name}", spec["claim"])
            try:
                env[name] = vp.lookup(claim, spec.get("field", "value"))
            except (KeyError, TypeError) as error:
                raise BuildError(f"plate {plate}: input {name}: claim {spec['claim']} has no {spec.get('field')}") from error
            if not isinstance(env[name], (int, float)):
                raise BuildError(f"plate {plate}: input {name}: claim {spec['claim']} holds no number at {spec.get('field', 'value')}")
            ctx.sources[name] = compact({"claim": spec["claim"], "field": spec.get("field")})
            ctx.cites[name] = [spec["claim"]]
        elif spec.get("model"):
            file = defn.get("model")
            model = models.get(file) if file else None
            if model is None:
                raise BuildError(f"plate {plate}: input {name} reads a model, so the plate needs \"model\" naming a file in data/")
            try:
                env[name] = vp.numeric_tree(vp.lookup(model, spec["model"]))
            except (KeyError, TypeError) as error:
                raise BuildError(f"plate {plate}: input {name}: model {file} has nothing at {spec['model']}") from error
            if env[name] is None:
                raise BuildError(f"plate {plate}: input {name}: model {file} holds no number at {spec['model']}")
            ctx.sources[name] = {"file": file, "model": spec["model"]}
            ctx.cites[name] = []
        else:
            raise BuildError(f"plate {plate}: input {name} needs a claim or a model path")
    controls = defn.get("controls") or []
    for control in controls:
        if control["name"] in env:
            raise BuildError(f"plate {plate}: control {control['name']} has the same name as an input")
        if control.get("type") != "segmented":
            env[control["name"]] = control_default(control)
            ctx.reader.add(control["name"])
    for control in controls:
        if control.get("type") == "segmented":
            stands = {o["value"]: o["is"] for o in control["options"] if o.get("is")}
            for name in stands.values():
                if name not in env:
                    raise BuildError(f"plate {plate}: control {control['name']}: a stop stands for {name}, which is not an input or another control")
            default = control_default(control)
            env[control["name"]] = env[stands[default]] if default in stands else None if stands else default  # with stands, a stop with none is blank
            if stands:
                ctx.stands[control["name"]] = stands
            ctx.cites[control["name"]] = [c for name in stands.values() for c in ctx.cites.get(name, [])]
            ctx.reader.add(control["name"])


def nice_axis(plate, scale, domain, numbers, cap=None):
    """The domain and ticks of one axis, checked against the numbers it must hold."""
    if scale == "log":
        if numbers and min(numbers) <= 0:
            raise BuildError(f"plate {plate}: a log scale cannot hold zero or a negative number")
        lo, hi = domain or [10.0 ** math.floor(math.log10(min(numbers))), 10.0 ** math.ceil(math.log10(max(numbers)))]
        hi = hi * 10 if hi == lo else hi
        if lo <= 0:
            raise BuildError(f"plate {plate}: a log scale needs a positive domain")
        ticks = [10.0 ** e for e in range(math.ceil(math.log10(lo) - 1e-9), math.floor(math.log10(hi) + 1e-9) + 1)]
    else:
        lo, hi = domain or nice_domain(numbers, cap)
        if hi <= lo:
            raise BuildError(f"plate {plate}: plot.domain must run low to high")
        ticks = nice_ticks(lo, hi)
    if numbers and (min(numbers) < lo or max(numbers) > hi):
        raise BuildError(f"plate {plate}: plot.domain {[lo, hi]} would clip a value; numbers run {min(numbers)} to {max(numbers)}")
    return {"scale": scale, "domain": [lo, hi], "ticks": ticks}


def numbers_of(rows):
    return [n for r in rows for n in (r["value"], r["low"], r["high"]) if n is not None]


def one_unit(plate, rows, where="one axis"):
    units = {r["unit"] for r in rows if r["text"]}
    if len(units) > 1:
        raise BuildError(f"plate {plate}: {where}, one unit; these rows hold {sorted(units)}. "
                         "plot.units renames a unit; a row's convert changes one, with the arithmetic in the claim's derived text")
    return next(iter(units), "")


def position(plot, value):
    lo, hi = plot["domain"]
    t = math.log10 if plot["scale"] == "log" else float
    return round((t(value) - t(lo)) / (t(hi) - t(lo)), 4)


def place_on(axis, rows):
    for r in rows:
        for key, source in (("frac", "value"), ("lo", "low"), ("hi", "high")):
            if r[source] is not None:
                r[key] = position(axis, r[source])
        if "frac" not in r and r.get("lo") == r.get("hi") and r.get("lo") is not None:
            r["frac"] = r["lo"]


def plot_marks(ctx):
    """Labeled reference ticks on a ruler: a yardstick, or a baseline such as all occupations."""
    out = []
    for mark in ctx.plot.get("marks") or []:
        made = {"id": mark.get("id") or mark["label"], "label": own_text(ctx.plate, "mark label", mark["label"]), "when": mark.get("when"), "group": mark.get("group"), "unit": mark.get("unit", "")}
        if mark.get("claim"):
            claim = usable(ctx, f"mark {mark['label']}", mark["claim"])
            ctx.plate_cites.add(mark["claim"])
            made.update(value=claim.get("value"), low=claim.get("low"), high=claim.get("high"), unit=(ctx.plot.get("units") or {}).get(claim.get("unit"), claim.get("unit") or ""))
        else:
            exprs = {part: mark[part] for part in ("value", "low", "high") if mark.get(part)}
            for expr in exprs.values():
                ctx.plate_cites.update(c for n in names_in(expr) for c in ctx.cites.get(n, []))
            made.update({part: calc(ctx.plate, f"mark {mark['label']}", expr, ctx.env) for part, expr in exprs.items()}, f=exprs, digits=mark.get("digits"))
        made.setdefault("low", None)
        made.setdefault("high", None)
        made.setdefault("value", None)
        digits = mark.get("digits")
        low, high = (rounded(made["low"], digits), rounded(made["high"], digits)) if made.get("f") else (made["low"], made["high"])
        shown = rounded(made["value"], digits) if made.get("f") else made["value"]
        made["text"] = value_text(shown, low, high, ctx.plot.get("signed"))
        out.append(made)
    return out


def resolve_band(band, rows, projected_from):
    """The wash between a low and a high: two named series, the spread across series, or each point's own range."""
    if not band:
        return None
    points = {}
    if band.get("across") == "range":
        for r in rows:
            if r["low"] is not None and r["high"] is not None:
                points[r["x"]] = (r["low"], r["high"])
    elif band.get("across") == "series":
        by_x = {}
        for r in rows:
            if r["value"] is not None:
                by_x.setdefault(r["x"], []).append(r["value"])
        points = {x: (min(values), max(values)) for x, values in by_x.items() if len(values) > 1}
    else:
        low = {r["x"]: r["value"] for r in rows if r["series"] == band.get("low")}
        high = {r["x"]: r["value"] for r in rows if r["series"] == band.get("high")}
        points = {x: (low[x], high[x]) for x in sorted(low.keys() & high.keys())}
    return [[x, lo, hi, 1 if projected_from is not None and x >= projected_from else 0] for x, (lo, hi) in sorted(points.items())] or None


def finish_lines(ctx, rows, plot):
    plate = ctx.plate
    plot["scale"] = plot.get("scale") or "linear"
    if plot["scale"] == "log":
        raise BuildError(f"plate {plate}: a log scale carries squares, never bars; use a ladder")
    plot["xdomain"] = [min(r["x"] for r in rows), max(r["x"] for r in rows)]
    band = plot.pop("band", None)
    if plot.get("select") == "point":
        plot["dots"] = True
    if plot["type"] == "lines":
        numbers = numbers_of(rows)
        if not numbers:
            raise BuildError(f"plate {plate}: no row holds a number")
        plot.update(nice_axis(plate, "linear", plot.get("domain"), numbers), unit=one_unit(plate, rows))
        plot["band"] = resolve_band(band, rows, plot.get("projected_from"))
        return
    panels = plot.get("panels")
    own_axes = bool(panels) and plot.get("axis") != "shared"
    if not panels:
        panels = [{"id": name, "label": name} for name in dict.fromkeys(r["series"] for r in rows)]
        for r in rows:
            r["panel"] = r["series"]
    known = {p["id"] for p in panels}
    if any(r.get("panel") not in known for r in rows):
        raise BuildError(f"plate {plate}: every row needs a panel from plot.panels: {sorted(known)}")
    shared = nice_axis(plate, "linear", plot.get("domain"), numbers_of(rows)) if not own_axes else None
    if shared:
        plot.update(shared, unit=one_unit(plate, rows))
    finished = []
    for panel in panels:
        mine = [r for r in rows if r.get("panel") == panel["id"]]
        unit = one_unit(plate, mine, f"panel {panel['id']}")
        axis = shared or nice_axis(plate, "linear", panel.get("domain"), numbers_of(mine) or [0, 1])
        title = panel["label"] if (not unit or shared or unit in panel["label"]) else f'{panel["label"]} ({unit})'
        scope = (band or {}).get("panel")
        finished.append(compact({"id": panel["id"], "label": own_text(plate, "panel label", panel["label"]), "title": title, "unit": unit, **axis,
                                 "band": resolve_band(band, mine, plot.get("projected_from")) if not scope or scope == panel["id"] else None}))
    plot["panels"] = finished
    plot.setdefault("domain", finished[0]["domain"])
    plot.setdefault("ticks", finished[0]["ticks"])
    plot.setdefault("unit", finished[0]["unit"])


def finish_rulers(ctx, rows, plot):
    plate, kind = ctx.plate, plot["type"]
    marks = plot_marks(ctx)
    groups = [dict(g) for g in plot.get("groups") or [{"id": None}]]
    if not any(numbers_of([r for r in rows if r.get("group") == g["id"]]) for g in groups):
        raise BuildError(f"plate {plate}: no row holds a number")
    for group in groups:
        mine = [r for r in rows if r.get("group") == group["id"]]
        here = [m for m in marks if m.get("group") == group["id"]]
        scale = group.get("scale") or plot.get("scale") or "linear"
        mark = group.get("mark") or ("bar" if kind == "bars" else "meter" if kind == "meter" else "square")
        if scale == "log" and mark in ("bar", "meter"):
            raise BuildError(f"plate {plate}: a log scale carries squares, never bars; use a ladder")
        if kind == "meter" and not (group.get("domain") or plot.get("domain")):
            raise BuildError(f"plate {plate}: a meter needs plot.domain, the one fixed scale its stops share; a row past it is off_scale")
        on_scale = [r for r in mine if not r.get("off_scale")]
        # A meter's spread may run past its fixed scale: the line stops at the end, and the row's words print how far it runs.
        numbers = ([n for r in on_scale for n in (r["value"], r["low"]) if n is not None] if kind == "meter" else numbers_of(on_scale)) + [n for m in here for n in (m["value"], m["low"], m["high"]) if n is not None]
        fixed = group.get("domain") or plot.get("domain")
        reach = setting_reach(ctx, on_scale, scale) if kind != "meter" else []  # fixed axes: a domain holds every figure any setting reaches; a meter's is fixed by hand
        if fixed and reach and (min(reach) < min(fixed) or max(reach) > max(fixed)) and not (plot.get("fit") or plot.get("rescale")):
            print(f"warning: plate {plate}: a setting takes a figure to {number(rounded(min(reach)))} to {number(rounded(max(reach)))}, off plot.domain {fixed}; plate.js holds it at the end", file=sys.stderr)
        if not fixed and not (plot.get("fit") or plot.get("rescale")):
            numbers += reach
        axis = nice_axis(plate, scale, fixed, numbers, cap=1.25 if mark == "bar" and not fixed else None)
        group.update(axis, mark=mark, unit=one_unit(plate, mine, f"group {group['id']}" if group["id"] else "one axis"))
        group["zero"] = position(axis, 0) if axis["scale"] != "log" else None
        place_on(axis, mine)
        for m in here:
            place_on(axis, [m])
    for group in groups:
        group.update(diverging=group["domain"][0] < 0 or None)
    if plot.get("groups"):
        plot["groups"] = [compact(g) for g in groups]
    first = groups[0]
    plot.update(scale=first["scale"], domain=first["domain"], ticks=first["ticks"], unit=first["unit"], mark=first["mark"], zero=first["zero"], diverging=first.get("diverging"))
    if marks:
        plot["marks"] = [compact(m) for m in marks]
    if plot.get("scales"):
        finish_scales(ctx, rows, plot)
    if plot.get("sort") and plot.get("pair"):
        order_pairs(ctx, rows, control_stop(ctx.defn, plot["sort"]))
    elif plot.get("sort"):
        order_rows(rows, control_stop(ctx.defn, plot["sort"]))


def finish_scales(ctx, rows, plot):
    """A meter's other fixed scales, by the stops of a control: {"control": "scale", "stops": {"near": [0, 25], "all": [0, 220]}}. Every row on one scale at a
    time; a row past the scale chosen is marked off_scale, and the widest scale must hold every row's figure."""
    plate, scales = ctx.plate, plot["scales"]
    default = control_stop(ctx.defn, scales["control"])
    options = {o["value"] for c in ctx.defn["controls"] if c["name"] == scales["control"] for o in c["options"]}
    if set(scales["stops"]) != options or scales["stops"][default] != plot["domain"]:
        raise BuildError(f"plate {plate}: plot.scales must give a domain for every stop of {scales['control']}, and plot.domain is the default stop's")
    numbers = [r["value"] for r in rows if r["value"] is not None]
    if max(numbers) > max(hi for _, hi in scales["stops"].values()):
        raise BuildError(f"plate {plate}: the widest of plot.scales must hold every row; numbers run to {max(numbers)}")
    plot["scales"] = {"control": scales["control"], "stops": {stop: {"domain": domain, "ticks": nice_ticks(*domain)} for stop, domain in scales["stops"].items()}}


def pair_members(defn):
    """The two names of a pair, in the order the plate lists them."""
    return [m["name"] for m in next(s for s in defn["rows"] if s.get("pair"))["pair"]]


def order_pairs(ctx, rows, by):
    """A pair's rows by its first figure, by its second, or by name, at the default stop. plate.js drawRulers sorts the same way."""
    stop, member = default_stop(ctx.defn), pair_members(ctx.defn)[1 if by == "second" else 0]
    size = {r["key"]: r["value"] for r in rows if r.get("series") == member and r.get("when") in (None, stop) and r["value"] is not None}
    rows.sort(key=(lambda r: r["label"]) if by == "name" else (lambda r: -size.get(r["key"], -math.inf)))


def order_rows(rows, by):
    """Biggest first; by a row's tag, tagged groups in the order they first appear. plate.js sorts the same way."""
    tags = {tag: i for i, tag in enumerate(dict.fromkeys(r.get("tag") or "" for r in rows))}
    rows.sort(key=lambda r: ((tags[r.get("tag") or ""] if by == "tag" else 0), -(r["value"] if r["value"] is not None else -math.inf)))


def finish_instrument(ctx, rows, plot):
    """Each computed row has its own thin ruler, from zero to what its formula reaches with the settings at their largest."""
    combos = setting_extremes(ctx)
    for env in combos:
        run_formulas(ctx, env)
    for r in rows:
        if not r.get("f"):
            continue
        spec = next((s for s in ctx.defn["rows"] if s.get("id") == r["key"]), {})
        numbers = [n for env in combos for n in (calc(ctx.plate, f"row '{r['key']}'", expr, env) for expr in r["f"].values()) if n is not None]
        r["axis"] = {"domain": spec.get("domain") or nice_domain(numbers or [1]), **({"scale": spec["scale"]} if spec.get("scale") else {})}
        place_on({"scale": "linear", **r["axis"]}, [r])


def setting_extremes(ctx, cap=64):
    base = dict(ctx.env)
    controls = ctx.defn.get("controls") or []
    for control in controls:
        if control.get("type") == "range" or (control.get("type") == "number" and base[control["name"]] is not None):
            base[control["name"]] = control["max"]
    combos = [base]
    for control in controls:
        stands = ctx.stands.get(control["name"])
        if stands:
            combos = [{**env, control["name"]: env[stands[o["value"]]] if o["value"] in stands else None} for env in combos for o in control["options"]][:cap]
    return combos


def setting_corners(ctx, cap=64):
    """The settings at their corners: every typed or dragged control at its least and at its most, each with every stop a control stands for."""
    controls = ctx.defn.get("controls") or []
    typed = [c for c in controls if c.get("type") == "range" or (c.get("type") == "number" and ctx.env.get(c["name"]) is not None)]
    combos = [{**ctx.env, **{c["name"]: c[end] for c in typed}} for end in ("min", "max")] if typed else [dict(ctx.env)]
    for control in controls:
        stands = ctx.stands.get(control["name"])
        if stands:
            combos = [{**env, control["name"]: env[stands[o["value"]]] if o["value"] in stands else None} for env in combos for o in control["options"]][:cap]
    return combos


def setting_reach(ctx, rows, scale):
    """Every figure the formula rows here reach at the settings' corners: what a fixed axis must hold. A log ruler takes only what it can draw."""
    computed = [r for r in rows if r.get("f")]
    if not computed:
        return []
    out = []
    for env in setting_corners(ctx):
        try:
            run_formulas(ctx, env)
            out += [v for r in computed for expr in r["f"].values() if (v := evaluate(expr, env)) is not None]
        except (BuildError, SyntaxError, ValueError, KeyError, TypeError, ZeroDivisionError):
            continue  # a corner the formulas cannot reach draws nothing
    return [v for v in out if v > 0] if scale == "log" else out


def run_formulas(ctx, env):
    for spec in ctx.defn.get("rows") or []:
        formula = spec.get("formula")
        if formula and {"value", "low", "high"} & set(formula) and spec.get("id"):
            values = {part: calc(ctx.plate, f"row '{spec['id']}'", formula[part], env) if formula.get(part) else None for part in ("value", "low", "high")}
            env[spec["id"]] = values["value"] if values["value"] is not None else values["low"]
            env[f"{spec['id']}_low"], env[f"{spec['id']}_high"] = values["low"], values["high"]


def finish_plot(ctx, rows):
    """Works out each axis: domain and ticks; rows on a ruler also get their positions on it."""
    defn = ctx.defn
    plot = {k: v for k, v in defn["plot"].items() if k != "units"}
    kind = plot["type"]
    if plot.get("highlight_by"):
        plot["highlight"] = control_stop(defn, plot["highlight_by"])
    if kind in LINE_KINDS:
        finish_lines(ctx, rows, plot)
    elif kind in RULER_KINDS or kind == "meter":
        finish_rulers(ctx, rows, plot)
    elif kind == "instrument":
        finish_instrument(ctx, rows, plot)
    elif kind == "countdown":
        try:
            countdown.finish(defn, rows, ctx.claims, plot, NO_MEASUREMENT)
        except ValueError as error:
            raise BuildError(f"plate {ctx.plate}: {error}") from None
    if plot.get("count"):
        count = plot["count"]
        ctx.plate_cites.update(c for n in names_in(count["unit"]) for c in ctx.cites.get(n, []))
        calc(ctx.plate, "count unit", count["unit"], ctx.env)
        plot["count"] = {"unit": count["unit"], "noun": own_text(ctx.plate, "noun", count["noun"]), "nouns": own_text(ctx.plate, "noun", count.get("nouns") or f'{count["noun"]}s'),
                         "cap": count.get("cap", 200), "control": f'{defn["id"]}-plot'}
    return compact(plot)


def evidence_text(claim, limit, hollow=False):
    kind = claim["source"].get("kind")
    label = EVIDENCE_LABEL.get(kind, "Source")
    if hollow and kind in MODELED_IN:  # a hollow mark: a company's own report of a modeled figure says both, never the key's "filled: company-reported" alone (critique M2)
        label = f"Modeled estimate in {MODELED_IN[kind]}"
    return f"{label}, partly verified. Limit: {limit}" if claim["status"] == "partly" else f"{label}, verified against the source."


def short_name(publisher):
    return re.sub(r"\s*\(.*\)$", "", str(publisher)).strip()


def row_fields(defn, row, spec_boundary, claims):
    """What a sentence can say about a row."""
    claim = claims.get(row.get("claim"))
    cited = [claims[c] for c in row.get("cites") or []]
    boundary = spec_boundary or defn.get("boundary") or (claim or {}).get("boundary") or ""
    evidence = evidence_text(claim, row.get("limit"), row.get("hollow")) if claim else ("Modeled from the figures in its receipts." if cited else "Modeled from the reader's settings." if row.get("f") else "")
    source = short_name(claim["source"]["publisher"]) if claim else "; ".join(dict.fromkeys(short_name(c["source"]["publisher"]) for c in cited))
    published = us_date(claim["source"].get("published")) if claim else ""
    plain = {k: row.get(k) if row.get(k) is not None else "" for k in ("series", "end", "column", "tag")}
    panel = next((p.get("label") for p in defn["plot"].get("panels") or [] if p.get("id") == row.get("panel")), row.get("panel") or "")
    figure = lambda v: "" if v is None else Fig(rounded(v, row.get("digits")) if row.get("f") else v)
    return {
        "label": row["label"], **plain, "panel": panel, "group": row.get("group") or "", "display": row["display"], "text": row["text"] or "",
        "unit": row["unit"], "year": row["year"] if row["year"] is not None else "", "boundary": sentence(boundary), "value": figure(row["value"]), "low": figure(row["low"]), "high": figure(row["high"]),
        "evidence": evidence, "source": source, "published": published, "limit": row.get("limit", ""),
    }


def tidy(text):
    """A sentence whose year or boundary came up empty."""
    return re.sub(r"\s+", " ", re.sub(r",\s*\.", ".", text)).strip()


def plate_field_values(ctx, row, fields):
    """Fields a plate computes per row, for its sentences and table columns."""
    scope = {**ctx.env, "value": row["value"], "low": row["low"], "high": row["high"]}
    return {name: number(rounded(result, spec.get("digits"))) if (result := calc(ctx.plate, f"field {name}", spec["formula"], scope)) is not None else ""
            for name, spec in fields.items()}


# Markup ---------------------------------------------------------------------------------------------

def controls_html(defn, skip=(), only=None):
    """The claim zone's settings. skip: the plot's switch, which the build writes in the bar over the plot, where plate.js keeps it, and the switches at the
    plot's head and foot. Shown under the js class before the plate starts (no hidden attribute), so the claim zone has its final height at the first paint."""
    plain, more = [], []
    for c in defn.get("controls") or []:
        if c.get("name") in skip or (only is not None and c.get("name") != only):
            continue
        name, label = escape(c["name"]), escape(own_text(defn["id"], "control label", c["label"]))
        default = control_default(c)
        if c.get("type") == "segmented":
            options = "".join(
                f'<label><input type="radio" name="{name}" value="{escape(o["value"])}"{" checked" if o["value"] == default else ""}>'
                f'<span>{escape(own_text(defn["id"], "control label", o["label"]))}</span></label>' for o in c["options"])
            part = f'<fieldset class="segmented" data-param="{name}"><legend>{label}</legend>{options}</fieldset>'
        elif c.get("type") == "range":
            lo, hi, step = c["min"], c["max"], c.get("step", 1)
            attrs = f'min="{lo}" max="{hi}" step="{step}" value="{default}"'
            presets = "".join(f'<button type="button" data-preset="{p}">{p}</button>' for p in c.get("presets") or [])
            presets_data = f' data-presets="{",".join(str(p) for p in c["presets"])}"' if c.get("presets") else ""
            part = (f'<div class="slider" data-param="{name}"{presets_data}><label for="{defn["id"]}-{name}">{label}</label>'
                    f'<input type="range" id="{defn["id"]}-{name}" {attrs}><input type="number" {attrs} aria-label="{label}, typed">'
                    f'<span class="slider-stops caption"><span>{lo}</span><span>{hi}</span></span>'
                    f'{f"""<span class="slider-presets" role="group" aria-label="{label}, presets">{presets}</span>""" if presets else ""}</div>')
        elif c.get("type") == "number":
            value = f' value="{default}"' if default is not None else ""
            part = (f'<div class="slider is-typed" data-param="{name}" data-blank><label for="{defn["id"]}-{name}">{label}</label>'
                    f'<input type="number" id="{defn["id"]}-{name}" min="{c["min"]}" max="{c["max"]}" step="{c.get("step", 1)}"{value}></div>')
        else:
            raise BuildError(f"plate {defn['id']}: unknown control type {c.get('type')!r}")
        (more if c.get("more") else plain).append(part)
    if only is not None:  # the one control, bare, for the bar over the plot
        return "".join(plain + more)
    if more:
        plain.append(f'<details class="plate-more" id="{escape(defn["id"])}-more"><summary>{escape(own_text(defn["id"], "more", defn.get("more") or "More assumptions"))}</summary><div class="plate-controls">{"".join(more)}</div></details>')
    return f'<div class="plate-controls" data-js>{"".join(plain)}</div>' if plain else ""


def control_words(control):
    default = control_default(control)
    return next((o["label"] for o in control.get("options", []) if o["value"] == default), default if default is not None else "blank")


def setting_data(defn):
    out = []
    for c in defn.get("controls") or []:
        if c.get("auto"):
            continue
        out.append(compact({"name": c["name"], "label": c["label"], "options": {o["value"]: o["label"] for o in c["options"]} if c.get("options") else None}))
    return out


def setting_line(defn):
    shown = [f"{c['label']}: {control_words(c)}" for c in defn.get("controls") or [] if not c.get("auto")]
    return f'<p class="caption plate-setting">Setting shown: {escape("; ".join(str(s) for s in shown))}.</p>' if shown else ""


SPREAD_KEY = '<li><span class="plate-key is-spread"></span>Spread, not a confidence interval</li>'
PAST_SCALE = "Runs past this scale"


def legend_html(data):
    items = []
    plot = data["plot"]
    if plot.get("key"):  # a plate whose marks mean their own thing says so; a page's sheet draws each shape
        shape = lambda k: '<span class="plate-square is-%s"></span>' % escape(k["shape"]) if k.get("shape") else ""
        return f'<ul class="legend plate-legend">{"".join(f"<li>{shape(k)}{escape(own_text(data['id'], 'key', k['label']))}</li>" for k in plot["key"])}</ul>'
    if plot["type"] == "meter":  # the parts by ink, what a stop leaves out, the spread, and a figure past the scale; never chart hues on a needle plate
        keys = ("plate-key is-part is-p1", "plate-key is-part is-p2", "plate-key is-part is-p3")
        # Every part a row draws is named, each with the ink its place gives it: a row that splits its parts differently adds its own words (resource-use critic 3).
        parts = dict.fromkeys((min(i, 2), s["label"]) for r in data["rows"] for i, s in enumerate(r.get("segments") or []))
        items += [f'<li><span class="{keys[i]}"></span>{escape(label)}</li>' for i, label in parts]
        if any(s.get("at") for r in data["rows"] for s in r.get("segments") or []):
            items.append('<li><span class="plate-key is-part is-ghost"></span>Not counted at this setting</li>')
        if any(r.get("low") is not None and r.get("high") is not None for r in data["rows"]) and not plot.get("foot_switch"):  # a plate with a foot keys it there
            items.append(SPREAD_KEY)
        if any(r.get("off_scale") and not r.get("segments") for r in data["rows"]):  # a row with parts says so on its own bar
            items.append('<li><span class="plate-key is-part is-off"></span>Past this scale; the figure is printed</li>')
    names = list(dict.fromkeys(r["series"] for r in data["rows"] if r.get("series") and r.get("x") is not None))
    is_lines = plot["type"] == "lines"
    if is_lines and len(names) > 6:  # up to six, each line's end names it with its figure
        items += [f'<li data-series="{escape(n)}"><span class="plate-key{" is-on" if n == plot.get("highlight") else ""}"></span>{escape(n)}</li>' for n in names]
    if plot["type"] == "multiples" and plot.get("highlight_by"):
        items += ['<li><span class="plate-key is-on"></span>Selected</li>', '<li><span class="plate-key"></span>Others</li>']
    if any(p.get("band") for p in plot.get("panels") or []) or plot.get("band") and (plot.get("band_label") or not is_lines):  # named lines at its edges need no key
        items.append(f'<li><span class="plate-key is-band"></span>{escape(plot.get("band_label") or "Range")}</li>')
    if plot.get("pair_names") and not plot.get("pair"):  # bars name themselves: each figure says which it is, and the first row's bars carry their names
        items += [f'<li><span class="plate-square"></span>{escape(plot["pair_names"][0])}</li>', f'<li><span class="plate-square is-b"></span>{escape(plot["pair_names"][1])}</li>']
    if any(r.get("projected") for r in data["rows"]) and not (is_lines and all(r.get("projected") for r in data["rows"])):
        items.append('<li><span class="plate-key is-proj"></span>Projection</li>')
    hollow = {bool(r.get("hollow")) for r in data["rows"] if r.get("text")}
    if len(hollow) == 2 and plot["type"] != "meter":
        items += ['<li><span class="plate-square"></span>Measured or company-reported</li>', '<li><span class="plate-square is-hollow"></span>Modeled or estimated</li>']
    return f'<ul class="legend plate-legend">{"".join(items)}</ul>' if items else ""


def value_html(text):
    """Twin of plate.js valueCell: the figure and unit on one line, the range on the next, in the same words."""
    match = VALUE_WITH_RANGE.match(text or "")
    if not match:
        return escape(text)
    unit = f' <span class="ladder-unit">{escape(match[3])}</span>' if match[3] else ""
    return f'<span class="ladder-num">{escape(match[1])}</span> <span class="ladder-tag">{escape(match[2])}</span>{unit}'


def meter_parts(r, axis, stop):
    """A meter row's parts, stacked from zero on the fixed scale in their own order; a part this stop does not count stays as a dashed ghost (plate.js meterParts
    is the twin). A row past the scale with no parts draws one hatched bar to its end, with an arrow; one with parts draws them to the end and says it runs past.
    Either way its value cell prints the figure."""
    lo, hi = axis["domain"]
    if r.get("off_scale") and not r.get("segments"):
        return '<span class="meter-part is-off" style="--a:0;--w:1"></span><span class="meter-arrow" aria-hidden="true"></span>'
    parts, at = [], 0.0
    for i, part in enumerate(r.get("segments") or []):
        v = part.get("value") or 0
        a = min(1, max(0, (at - lo) / (hi - lo)))
        w = max(0, min(1 - a, v / (hi - lo)))
        counted = not part.get("at") or stop in part["at"]
        ink = ("meter-part is-p1", "meter-part is-p2", "meter-part is-p3")[min(i, 2)] + ("" if counted else " is-ghost")
        parts.append(f'<span class="{ink}" style="--a:{round(a, 4)};--w:{round(w, 4)}"{" hidden" if a >= 1 else ""}></span>')
        at += v
    if r.get("off_scale"):
        parts.append(f'<span class="meter-past" aria-hidden="true">{PAST_SCALE}</span>')
    return "".join(parts)


def off_now(r, data, axis):
    """Past the scale now drawn: always so on a meter with one scale, and by the figure where a control gives another."""
    if not r or not r.get("off_scale"):
        return False
    return not data["plot"].get("scales") or (r.get("value") or 0) > axis["domain"][1]


def pair_value(a, b, plot):
    """A pair's two figures, each naming which it is: "Spent 131.82", "Cash 123.03". plate.js pairCell is the twin."""
    return "".join(f'<span class="pair-fig {side}"><i class="pair-ink" aria-hidden="true"></i>{escape(word)} <span class="ladder-num">{escape((r or {}).get("text") or NO_FIGURE)}</span></span> '
                   for side, word, r in zip(PAIR_SIDES, plot["pair_short"], (a, b))).strip()


def pair_strip(rows, key, plot, shown):
    """The chosen row's own pairs, one a year, for the window: a trend beside the reading, on the row's own scale. The Table holds every figure. plate.js pairStrip is the twin."""
    years = {}
    for r in rows:
        if r["key"] == key and r.get("value") is not None:
            years.setdefault(r["year"], {})[r["series"]] = r["value"]
    top = max((v for pair in years.values() for v in pair.values()), default=0) or 1
    bars = lambda pair: "".join(f'<i class="{side}" style="--h:{round(pair.get(name, 0) / top, 4)}"></i>' for side, name in zip(PAIR_SIDES, plot["pair_names"]))
    items = "".join(f'<li data-year="{y}"{" class=\"is-now\"" if y == shown else ""}><span class="pair-cols">{bars(years[y])}</span><span>{y}</span></li>' for y in sorted(years))
    label = next(r["label"] for r in rows if r["key"] == key)
    return f'<div class="pair-strip"><p class="caption">{escape(label)} by fiscal year, on its own scale</p><ol aria-hidden="true">{items}</ol></div>'


def ladder_row(data, key, label, rows, axis, tag):
    plot = data["plot"]
    pair = plot.get("pair") == "bars"
    r = rows[0] if rows else None
    second = rows[1] if len(rows) > 1 else None
    if pair:  # by name, so a stop that holds only the second figure never draws it as the first
        r, second = (next((x for x in rows if x.get("series") == name), None) for name in plot["pair_names"])
    frac, lo, hi = (r.get("frac"), r.get("lo"), r.get("hi")) if r else (None, None, None)
    if axis.get("mark") == "meter":  # a figure past a meter's fixed scale stands at its end; the words say how far
        frac, lo, hi = (None if v is None else min(1, max(0, v)) for v in (frac, lo, hi))
    over = " is-over" if axis.get("mark") == "meter" and r and (r.get("hi") or 0) > 1 else ""  # its spread runs on past the scale
    x2 = second.get("frac") if second else None
    if second and frac is not None and x2 is not None:
        lo, hi = min(frac, x2), max(frac, x2)
    spot = ";".join(f"--{name}:{at}" for name, at in (("x", frac), ("lo", lo), ("hi", hi), ("x2", x2)) if at is not None)
    style = f' style="{spot}"' if spot else ""
    sign = ""
    if axis.get("diverging") and r and r.get("value") is not None:
        sign = " is-neg" if r["value"] < 0 else " is-pos"
    bar = axis.get("mark") == "bar"
    meter = axis.get("mark") == "meter"
    projected = " is-proj" if r and r.get("projected") else ""
    hollow = " is-hollow" if r and r.get("hollow") else ""
    text = r["display"] if r else data["not_counted"]
    if second:
        text = (r.get("fields") or {}).get("cell") if r else None
        text = text or f'{(r or {}).get("text") or ""} and {second.get("text") or ""} {(r or second).get("unit") or ""}'.strip()
    marks = (f'<span class="ladder-bar{hollow}{projected}"{"" if frac is not None else " hidden"}></span>' if bar else "") + (
        f'<span class="ladder-range{projected}"{"" if lo is not None and hi is not None else " hidden"}></span>')
    if meter:
        marks = (f'<span class="meter-parts">{meter_parts(r, axis, data["stops_now"].get(data.get("by")))}</span>' if r else "") + marks
    elif not bar:
        marks += f'<span class="ladder-mark{hollow}"{"" if frac is not None else " hidden"}></span>'
    if second or data["plot"].get("pair_names"):
        marks += f'<span class="ladder-mark is-b"{"" if x2 is not None else " hidden"}></span>'
    if pair:
        tag = plot["row_tag"].replace("{end}", (r or second or {}).get("end") or "") if plot.get("row_tag") else tag
        inside = lambda at: " is-in" if at is not None and at >= NAME_INSIDE else ""
        marks += "".join(f'<span class="pair-name {side}{inside(at)}" aria-hidden="true"{"" if at is not None else " hidden"}>{escape(name)}</span>'
                         for side, name, at in zip(PAIR_SIDES, plot["pair_names"], (frac, x2)))
        marks += f'<span class="pair-past" aria-hidden="true">{escape(plot["pair_past"])}</span>'
        sign += " is-past" if frac is not None and x2 is not None and r["value"] > second["value"] else ""
        sign += " is-first" if key == data["rows"][0]["key"] else ""
    words = f'<span class="ladder-tag">{escape(tag)}</span>' if tag else ""
    gap = " is-gap" if frac is None and lo is None and not (pair and x2 is not None) else ""
    gap += (" is-off" if off_now(r, data, axis) else "") + over
    return (f'<li class="ladder-row{sign}{gap}" data-row="{escape(key)}"{style}><span class="ladder-label">{escape(label)}{words}</span>'
            f'<span class="ladder-track">{marks}</span><span class="ladder-value">{pair_value(r, second, plot) if pair else value_html(text)}</span></li>')


def ladder_html(data, now):
    plot = data["plot"]
    groups = plot.get("groups") or [{"id": None, **{k: plot.get(k) for k in ("scale", "domain", "ticks", "unit", "mark", "zero", "diverging")}, "axis_label": plot.get("axis_label")}]
    keys = list(dict.fromkeys(r["key"] for r in data["rows"]))
    first = {}
    for r in data["rows"]:
        first.setdefault(r["key"], r)
    default_group = first[data["default"]].get("group")
    parts = []
    for group in groups:
        mine = [k for k in keys if first[k].get("group") == group.get("id")]
        rows = "".join(ladder_row(data, k, first[k]["label"], [r for r in now if r["key"] == k], group, first[k].get("tag")) for k in mine)
        top = max(abs(t) for t in group["domain"])
        grid = "".join(f'<i{" class=\"is-zero\"" if t == 0 else ""} style="--x:{position(group, t)}"></i>' for t in group["ticks"])
        for mark in plot.get("marks") or []:
            if mark.get("group") == group.get("id") and mark.get("frac") is not None:
                at = mark["frac"]
                active = all(data["stops_now"].get(control) == wanted for control, wanted in (mark.get("when") or {}).items())
                grid += (f'<i class="ladder-tick{" is-right" if at > 0.6 else ""}" data-mark="{escape(mark["id"])}" style="--x:{at}"{"" if active else " hidden"}>'
                         f'<span>{escape(f"{mark["label"]}, {mark.get("text") or ""} {mark.get("unit") or ""}".strip())}</span></i>')
        axis = "".join(f'<span style="--x:{position(group, t)}">{escape(tick_text(t, top))}</span>' for t in group["ticks"])
        needle = group.get("mark") == "bar" or plot.get("pair") or group.get("id") != default_group or first[data["default"]].get("frac") is None
        label = "".join(f'<p class="ladder-group-label">{escape(text)}</p>' for text in [group.get("label") or group.get("axis_label")] if text)
        ticked = any(m.get("group") == group.get("id") for m in plot.get("marks") or [])
        zero = f' style="--z:{group["zero"]}"' if group.get("zero") is not None else ""
        parts.append(f'<div class="ladder-group" style="flex-grow:{max(1, len(mine))}">{label}'
                     f'<div class="ladder{" no-needle" if needle else ""}{" has-ticks" if ticked else ""}" data-form="{escape("pair" if plot.get("pair") else group.get("mark") or "square")}"{zero}>'
                     f'<div class="ladder-grid" aria-hidden="true">{grid}<i class="ladder-needle"></i></div>'
                     f'<ol class="ladder-rows">{rows}</ol><div class="ladder-axis" aria-hidden="true">{axis}</div></div></div>')
    return f'<div class="ladder-groups">{"".join(parts)}</div>'


def spark_svg(points):
    xs, ys = [p[0] for p in points], [p[1] for p in points]
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
    d = "".join(f'{"L" if i else "M"}{(x - x0) / ((x1 - x0) or 1) * 100:.1f} {22 - (y - y0) / ((y1 - y0) or 1) * 20:.1f}' for i, (x, y) in enumerate(points))
    return f'<svg class="spark" viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true"><path class="m-line is-one" d="{d}"/></svg>'


def fixed_line(r):
    """One figure in a context row: the number apart from its words, so CSS can set it large. It reads the same aloud."""
    display, text = r["display"], r.get("text") or ""
    if "(" in text or not text or not display.startswith(text):
        return f'<span class="instrument-line">{value_html(display)}{f" {escape(r["series"])}" if r.get("series") else ""}</span>'
    words = " ".join(filter(None, [display[len(text):].strip(), r.get("series")]))
    return f'<span class="instrument-line"><span class="ladder-num">{escape(text)}</span> <span class="ladder-unit">{escape(words)}</span></span>'


def instrument_html(data, now, defn):
    keys = list(dict.fromkeys(r["key"] for r in now))
    groups = {g["id"]: g.get("label") for g in defn["plot"].get("groups") or []}
    parts, last_group = [], None
    for key in keys:
        rows = [r for r in now if r["key"] == key]
        r = rows[0]
        if r.get("group") != last_group and r.get("group") is not None:
            parts.append(f'<li class="instrument-group">{escape(groups.get(r["group"]) or r["group"])}</li>')
        last_group = r.get("group")
        label = f'<span class="ladder-label">{escape(r["label"])}{f"""<span class="ladder-tag">{escape(r["tag"])}</span>""" if r.get("tag") else ""}</span>'
        if r.get("spark"):
            track = f'<span class="instrument-spark">{spark_svg(r["spark"])}</span>'
        elif r.get("axis"):
            frac, lo, hi = r.get("frac"), r.get("lo"), r.get("hi")
            track = (f'<span class="ladder-track instrument-ruler"><span class="ladder-range{" is-proj" if r.get("projected") else ""}"{"" if lo is not None and hi is not None else " hidden"}></span>'
                     f'<span class="ladder-mark{" is-hollow" if r.get("hollow") else ""}"{"" if frac is not None else " hidden"}></span>'
                     f'<span class="instrument-ends" aria-hidden="true"><span>{number(r["axis"]["domain"][0])}</span><span>{number(r["axis"]["domain"][1])}</span></span></span>')
        else:
            track = '<span class="instrument-fixed"></span>'
        spot = ";".join(f"--{name}:{at}" for name, at in (("x", r.get("frac")), ("lo", r.get("lo")), ("hi", r.get("hi"))) if at is not None)
        style = f' style="{spot}"' if spot else ""
        value = "".join(fixed_line(x) for x in rows) if not r.get("axis") else value_html(r["display"])
        parts.append(f'<li class="instrument-row{"" if r.get("axis") else " is-fixed"}" data-row="{escape(key)}"{style}>{label}{track}<span class="ladder-value">{value}</span></li>')
    return f'<ol class="instrument">{"".join(parts)}</ol>'


def matrix_html(data, defn):
    columns = data["plot"]["columns"]
    head = "".join(f'<th scope="col">{escape(c["label"])}</th>' for c in columns)
    body = []
    for spec in defn["rows"]:
        cells = []
        for column in columns:
            key = f'{spec["id"]}--{column["id"]}'
            rows = [r for r in data["rows"] if r["key"] == key]
            if rows[0].get("words"):
                inner = f'<p class="matrix-words">{escape(rows[0]["display"])}</p>'
            else:
                # Bars only where a cell's figures share a unit, so length compares like with like.
                alike = len(rows) > 1 and len({r.get("unit") for r in rows}) == 1 and all(r.get("value") is not None for r in rows)
                top = max((r["value"] for r in rows), default=1) if alike else 1
                bar = lambda r: f'<span class="matrix-bar" style="--x:{round(r["value"] / top, 4)}"></span>' if alike else ""
                inner = '<ul class="matrix-figures">' + "".join(
                    f'<li class="matrix-figure{" is-hollow" if r.get("hollow") else ""}"><span class="plate-square"></span><span>{escape(r.get("before") or "")}'
                    f'<strong>{escape(f"{r.get("text")} {r.get("unit") or ""}".strip() if r.get("text") else NO_MEASUREMENT)}</strong>{escape(r.get("after") or "")}{bar(r)}</span></li>' for r in rows) + "</ul>"
            cells.append(f'<td data-row="{escape(key)}">{inner}</td>')
        body.append(f'<tr><th scope="row">{escape(spec["label"])}</th>{"".join(cells)}</tr>')
    return (f'<table class="matrix"><thead><tr><td></td>{head}</tr></thead><tbody>{"".join(body)}</tbody></table>')


def svg_open(data, width, height):
    return f'<svg class="plate-svg" viewBox="0 0 {width} {height}" role="img" aria-label="{escape(data["alt"])}">'


def trace(points, cls):
    """A series as a solid path, then a dashed one past the last historical year."""
    solid = [p for p in points if not p[2]]
    dashed = [p for p in points if p[2]]
    out = []
    for group, extra in ((solid, ""), (solid[-1:] + dashed if dashed else [], " is-proj")):
        if len(group) > 1:
            d = "".join(f'{"L" if i else "M"}{x:.1f} {y:.1f}' for i, (x, y, _) in enumerate(group))
            out.append(f'<path class="{cls}{extra}" d="{d}"/>')
    return "".join(out)


def line_end(name, r, names):
    """A line's name with its last figure; twin of plate-svg.js lines()."""
    figure = (r.get("text") or "").split(" (")[0]
    return figure if len(names) == 1 else f"{name[:1].upper()}{name[1:]} {figure}"


def line_marks(rows, plot, axis, x0, x1, y0, y1, needle, labels=True, width=10_000, inset=0):
    """Grid, baseline, ticks, band, and lines for one plot area; static twin of plate.js chart()."""
    lo, hi = axis["domain"]
    xlo, xhi = plot["xdomain"]
    fx = lambda v: x0 + inset + (v - xlo) / ((xhi - xlo) or 1) * (x1 - x0 - inset)
    fy = lambda v: y0 + (v - lo) / (hi - lo) * (y1 - y0)
    top = max(abs(lo), abs(hi))
    hue = " is-hue" if plot.get("type") == "lines" else ""
    out = []
    for t in axis["ticks"]:
        out.append(f'<line class="m-grid" x1="{x0}" x2="{x1}" y1="{fy(t):.1f}" y2="{fy(t):.1f}"/>'
                   f'<text class="m-tick" x="{x0 - 8}" y="{fy(t):.1f}" dy=".32em" text-anchor="end">{escape(tick_text(t, top))}</text>')
    base = fy(max(lo, 0))
    out.append(f'<line class="m-base" x1="{x0}" x2="{x1}" y1="{base:.1f}" y2="{base:.1f}"/>')
    step = max(1, math.ceil((xhi - xlo) / max(1, (x1 - x0) // 72)))
    for year in range(xlo, xhi + 1, step):
        out.append(f'<text class="m-tick" x="{fx(year):.1f}" y="{y0 + 20}" text-anchor="{"end" if width - fx(year) < 24 else "middle"}">{year}</text>')
    band = axis.get("band")
    if band:
        upper = [(fx(b[0]), fy(b[2]), b[3]) for b in band]
        lower = [(fx(b[0]), fy(b[1]), b[3]) for b in band]
        d = "".join(f'{"L" if i else "M"}{x:.1f} {y:.1f}' for i, (x, y, _) in enumerate(upper + lower[::-1])) + "Z"
        out.append(f'<path class="m-band{hue}" d="{d}"/>{trace(upper, f"m-band-edge{hue}")}{trace(lower, f"m-band-edge{hue}")}')
    names = list(dict.fromkeys(r["series"] for r in rows))
    lead = plot.get("highlight")
    for name in sorted(names, key=lambda n: n == lead):
        points = [r for r in rows if r["series"] == name and r["value"] is not None]
        cls = "m-line" + (" is-on" if name == lead else hue) + (" is-one" if len(names) == 1 and not lead and not hue else "")
        out.append(trace([(fx(r["x"]), fy(r["value"]), bool(r.get("projected"))) for r in points], cls))
        if len(points) == 1 or plot.get("dots") or hue and len(points) <= 6:
            for r in points:
                out.append(f'<rect class="m-dot is-solo{" is-hollow" if r.get("hollow") else ""}{" is-lead" if name == lead else hue}" x="{fx(r["x"]) - 5:.1f}" y="{fy(r["value"]) - 5:.1f}" width="10" height="10"/>')
        if labels and points and (len(names) <= 4 or name == lead):
            end = points[-1]
            out.append(f'<text class="m-label" x="{fx(end["x"]) + 8:.1f}" y="{fy(end["value"]):.1f}" dy=".32em">{escape(line_end(name, end, names) if hue else name)}</text>')
    for r in rows:
        if r["low"] is not None and r["high"] is not None:
            x = fx(r["x"]) + (r.get("dx") or 0)
            out.append(f'<line class="m-range{hue}" x1="{x:.1f}" x2="{x:.1f}" y1="{fy(r["low"]):.1f}" y2="{fy(r["high"]):.1f}"/>')
    if needle is not None:
        out.append(f'<line class="m-needle" x1="{fx(needle):.1f}" x2="{fx(needle):.1f}" y1="{y1}" y2="{y0}"/>')
    return "".join(out)


def lines_svg(data, now):
    needle = None if data["plot"].get("select") == "point" else int(data["default"])
    inset = 24 if needle == data["plot"]["xdomain"][0] else 0  # a needle on the first year stands clear of the ticks, or it reads as the y axis
    names = list(dict.fromkeys(r["series"] for r in now))
    room = max(len(line_end(n, [r for r in now if r["series"] == n][-1], names)) for n in names) * 9 + 16
    return f'{svg_open(data, 800, 450)}{line_marks(now, data["plot"], data["plot"], 72, 800 - max(40, min(260, room)), 422, 12, needle, inset=inset)}</svg>'


def multiples_svg(data, now):
    plot = data["plot"]
    panels = plot["panels"]
    cols = min(len(panels), 3)
    down = math.ceil(len(panels) / cols)
    cw, ch, gap = 248, 200, 24
    width, height = cols * cw + (cols - 1) * gap, down * ch + (down - 1) * gap
    needle = None if plot.get("select") == "point" else int(data["default"])
    cells = []
    for i, panel in enumerate(panels):
        rows = [r for r in now if r.get("panel") == panel["id"]]
        cells.append(f'<g transform="translate({(i % cols) * (cw + gap)} {(i // cols) * (ch + gap)})">'
                     f'<text class="m-title" x="0" y="22">{escape(panel["title"])}</text>{line_marks(rows, plot, panel, 48, cw - 8, ch - 24, 36, needle, labels=False, width=cw)}</g>')
    return f'{svg_open(data, width, height)}{"".join(cells)}</svg>'


def cell_text(r, field, data, by_label):
    if field == "setting":
        return by_label.get(r.get("when"), "")
    if field == "claims":
        return ", ".join(c for c in [r.get("claim"), *(r.get("cites") or [])] if c)
    if field == "source":
        return sources_of(r, data)
    if field == "boundary":
        return " ".join(dict.fromkeys(data["receipts"][c]["boundary"] for c in [r.get("claim"), *(r.get("cites") or [])] if c))
    if field in ("value", "low", "high"):
        value = r.get(field)
        return number(rounded(value, r.get("digits")) if r.get("f") else value) if value is not None else ""
    if field == "panel":
        return next((p["label"] for p in data["plot"].get("panels") or [] if p["id"] == r.get("panel")), r.get("panel") or "")
    if field in (r.get("fields") or {}):
        return r["fields"][field]
    if field in (r.get("cols") or {}):
        return r["cols"][field]
    value = r.get(field)
    return "" if value is None else str(value)


def sources_of(r, data):
    names, partly = [], False
    for claim_id in [r.get("claim"), *(r.get("cites") or [])]:
        if claim_id:
            names.append(data["receipts"][claim_id]["short"])
            partly = partly or data["receipts"][claim_id]["status"] == "partly"
    return f'{"; ".join(dict.fromkeys(names))}{", partly verified" if partly else ""}'


STATUS_WORD = {"verified": "verified", "partly": "partly verified"}
CELL_WARN = 80  # a Table cell holds short words; a longer one belongs on the Sources page


def claim_refs(ids, data):
    """Claim ids in a Table cell: each links to its receipt on the Sources page, with its status as a square (full or half) and a word, so without scripts a
    figure's claim and status are in the cell and its limit is one link away. The text reads "fp-001 verified, fp-015 partly verified"."""
    def one(claim_id):
        status = data["receipts"][claim_id]["status"]
        square = "st st-p" if status == "partly" else "st st-v"
        return (f'<span class="claim-ref"><a href="sources/#{data["id"]}-source-{escape(claim_id)}" data-claim="{escape(claim_id)}">'
                f'<span class="{square}" aria-hidden="true"></span>{escape(claim_id)}</a> {STATUS_WORD[status]}</span>')
    return ", ".join(one(c) for c in ids)


def row_ids(r):
    return list(dict.fromkeys(c for c in [r.get("claim"), *(r.get("cites") or [])] if c))


def table_html(defn, data, caption=""):
    spec = defn.get("table") or {}
    by_label = {}
    for c in defn.get("controls") or []:
        if c.get("name") == defn.get("by"):
            by_label = {o["value"]: o["label"] for o in c["options"]}
    rows = data["rows"]
    if spec.get("pairs"):  # one line per pair: the first member's row, with the second's figure and claim beside it
        lines = {}
        for r in rows:
            line = lines.get((r["key"], r.get("when")))
            if line:
                line.update(later=r["display"], cites=[r["claim"], *(line.get("cites") or [])])
            else:
                lines[r["key"], r.get("when")] = dict(r)
        rows = list(lines.values())
    labels = spec.get("labels") or {}
    if spec.get("across"):
        across, by = spec["across"], spec.get("by") or ["series"]
        panels = {p["id"]: p["label"] for p in data["plot"].get("panels") or []}
        tops = list(dict.fromkeys(r.get(across) for r in rows))
        groups = {}
        for r in rows:
            groups.setdefault(tuple(cell_text(r, f, data, by_label) for f in by), {})[r.get(across)] = r
        head = "".join(f'<th scope="col">{escape(labels.get(f, f.capitalize()))}</th>' for f in by) + "".join(f'<th scope="col">{escape(panels.get(t, str(t)))}</th>' for t in tops) + '<th scope="col">Claims</th>'
        body = []
        for names, cells in groups.items():
            ids = list(dict.fromkeys(c for r in cells.values() for c in row_ids(r)))
            first = f'<th scope="row">{escape(names[0])}</th>' + "".join(f"<td>{escape(n)}</td>" for n in names[1:])
            body.append(f'<tr>{first}{"".join(f"<td>{escape(cells[t].get("text") or "") if t in cells else ""}</td>" for t in tops)}<td>{claim_refs(ids, data)}</td></tr>')
    else:
        columns = spec.get("columns")
        if not columns:
            columns = [{"label": "Series" if data["plot"]["type"] in LINE_KINDS else "Row", "field": "label"}]
            if any(r.get("panel") for r in rows) and data["plot"].get("panels") and any(p["id"] != p["label"] for p in data["plot"]["panels"]):
                columns.append({"label": "Panel", "field": "panel"})
            if any(r.get("when") for r in rows):
                columns.append({"label": "Setting", "field": "setting"})
            if any(r.get("column") for r in rows):
                columns.append({"label": "Column", "field": "column"})
            if any(r.get("series") and r.get("x") is None for r in rows):
                columns.append({"label": "Part", "field": "series"})
            columns += [{"label": "Value", "field": "display"}, {"label": "Year", "field": "year"}, {"label": "Source", "field": "source"}]
        if not any(c["field"] == "claims" for c in columns):  # every Table states each figure's claims and their status
            columns = [*columns, {"label": "Claims", "field": "claims"}]
        head = "".join(f'<th scope="col">{escape(c["label"])}</th>' for c in columns)
        own = {s.get("id"): s["boundary"] for s in defn.get("rows") or [] if s.get("boundary")}  # a row's own boundary words stand before its claims' (ru-boundary)
        body = []
        for r in rows:
            cells = []
            for i, c in enumerate(columns):
                field = c["field"]
                text = own[r["key"]] if field == "boundary" and r["key"] in own else cell_text(r, field, data, by_label)
                if field == "display" and r.get("spark"):
                    text = "; ".join(f"{x}: {number(v)}" for x, v in r["spark"]) + f' {r["unit"]}'
                if field == "claims":
                    inner = claim_refs(row_ids(r), data)
                else:
                    inner = escape(text)
                    if len(text) > CELL_WARN:
                        print(f"warning: plate {data['id']}: a Table cell runs {len(text)} characters, past {CELL_WARN}, in column {c['label']!r}; the long words belong on the Sources page", file=sys.stderr)
                changes = (r.get("f") and field in ("display", "text", "value", "low", "high")) or field in (r.get("fields") or {})
                line = f'|{escape(r["series"])}' if r.get("x") is not None and r.get("series") else ""  # several series share a year, so a drawn plot's cell names its own
                live = f' data-cell="{escape(r["key"])}|{escape(r.get("when") or "")}|{escape(field)}{line}"' if changes else ""
                cells.append(f'<th scope="row"{live}>{inner}</th>' if i == 0 else f"<td{live}>{inner}</td>")
            when = f' data-when="{escape(r["when"])}"' if r.get("when") else ""
            body.append(f'<tr data-key="{escape(r["key"])}"{when}>{"".join(cells)}</tr>')
    also = "".join(f'<li>{escape(a["label"])}: {escape(a["display"])} {claim_refs([a["claim"]], data)}</li>' for a in data.get("also") or [])  # each with its claim and status (briefing critic 3)
    also = f'<ul class="plate-also caption">{also}</ul>' if also else ""
    return (f'<div class="table-scroll" tabindex="0" role="region" aria-label="Table of values"><table class="data-table plate-table"><caption>{escape(caption)}</caption>'
            f'<thead><tr>{head}</tr></thead><tbody>{"".join(body)}</tbody></table></div><p class="caption plate-count">{plural(len(body), "row")}</p>{also}')


def plural(n, one, many=None):
    return f"{n:,} {one if n == 1 else many or f'{one}s'}"


def check_words(r):
    """A receipt's status, with its limit: a verified figure can still carry one."""
    limit = f" Limit: {r['limit']}" if r.get("limit") else ""
    return f"{'Partly verified.' if r['status'] == 'partly' else 'Verified against the source.'}{limit}"


def listed(items):
    return items[0] if len(items) == 1 else " and ".join(items) if len(items) == 2 else f"{', '.join(items[:-1])}, and {items[-1]}"


def doc_key(r):
    return (r["url"], r["title"], r["publisher"], r["published"])


def tally_words(receipts):
    """How many sourced figures, from how many documents, and how they were checked, in one line."""
    partly = sum(r["status"] == "partly" for r in receipts.values())
    mix = ", ".join(t for t in (f"{len(receipts) - partly:,} verified" if len(receipts) > partly else "", f"{partly:,} partly verified" if partly else "") if t)
    return f"{plural(len(receipts), 'sourced figure')} from {plural(len({doc_key(r) for r in receipts.values()}), 'document')}: {mix}."


BRIEFING_PAGES = {"ai/index.html", "data-centers/index.html", "data-centers/resource-use/index.html", "energy/index.html"}  # the pages scripts/build_briefing.py copies plates from (its PAGES)
TAKE_OPEN = '<details class="plate-take" data-js><summary>Print or download</summary>'


def collar_html(plate, page, receipts, svg):
    """The plate's foot: its sources line and the link to its section of the page's Sources page, whose address prints on paper; then what leaves the page,
    behind one disclosure, "Take this plate", so the collar keeps one line (R3 5)."""
    folder = posixpath.dirname(page)
    url = f"{vp.OWN_ORIGIN}{f'{folder}/' if folder else ''}sources/#{plate}"
    out = ['<button type="button" data-print-plate>Print chart</button>', '<button type="button" data-csv>Download CSV</button>',
           f'<button type="button" data-svg{"" if svg else " hidden"}>Download SVG</button>']
    if page in BRIEFING_PAGES:  # plate.js drops it on the Briefing itself
        out.append(f'<a href="{posixpath.relpath("briefing", folder or ".")}/#add={plate}" data-add-briefing>Add to a briefing</a>')  # ../../ from Resource Use
    return (f'<div class="plate-collar"><div class="plate-collar-sources"><p class="caption plate-source-line">{escape(tally_words(receipts))}</p>'
            f'<p class="plate-sources-link"><a href="sources/#{plate}" data-url="{escape(url)}">Chart sources</a></p></div>'
            f'{TAKE_OPEN}<div class="plate-out" data-js>{"".join(out)}</div></details></div>')


def measure_of(claim):
    return ": ".join(t for t in (claim.get("entity"), claim.get("metric")) if t)


def figure_of(claim):
    text = value_text(claim.get("value"), claim.get("low"), claim.get("high"))
    return f'{text} {claim.get("unit") or ""}'.strip() if text else ""


OPEN_ROWS = 8  # a source with more claims than this folds them into a disclosure; theme.js opens it for a link to one of them


def said(label, text):
    """A receipt's boundary or arithmetic, folded behind its name (DIRECTION-R2 3.14): the wall of shared wording reads as one line, and opens in place.
    Print opens every disclosure, so paper keeps the words."""
    return f'<details class="source-detail"><summary>{label}</summary><p class="caption">{escape(text)}</p></details>'


def documents_html(prefix, receipts, claims, anchored):
    """Receipts on a Sources page, one entry per source document. What every claim from a document shares is said once, and each claim is a row under it;
    rows that share a boundary and a status stand under one line that states them. Each receipt keeps the id {prefix}-source-{claim}, and the first entry on
    the page for a claim also takes src-{claim}: anchored holds the claims already taken. Each receipt carries data-status (verified or partly), so the
    page's Show filter can keep the partly verified ones (sources.css)."""
    def anchor(claim_id):
        if claim_id in anchored:
            return ""
        anchored.add(claim_id)
        return f' id="src-{escape(claim_id)}"'
    docs = {}
    for claim_id, r in receipts.items():
        docs.setdefault(doc_key(r), []).append(claim_id)
    items = []
    for (url, title, publisher, published), ids in docs.items():
        rs = [receipts[c] for c in ids]
        first = rs[0]
        same = {field: len({str(r.get(field) or "") for r in rs}) == 1 for field in ("year", "boundary", "quote", "derived")}
        same["check"] = len({check_words(r) for r in rs}) == 1
        dated = f" Value year {first['year']}." if same["year"] and first.get("year") else ""
        dated += f" {EVIDENCE_LABEL[first['kind']]}." if first.get("kind") in EVIDENCE_LABEL else ""  # one document, one kind: an agency figure, a filing, a preprint
        if len(ids) == 1:
            claim_id = ids[0]
            derived = said("Arithmetic", first["derived"]) if first.get("derived") else ""
            items.append(
                f'<li id="{prefix}-source-{escape(claim_id)}" data-status="{first["status"]}"><p class="plate-source-title"{anchor(claim_id)}><a href="{escape(url)}">{verbatim(title)}</a></p>'
                f'<p class="caption">{verbatim(publisher)}, published {escape(published)}.{dated}</p>'
                f'<blockquote class="plate-quote">{verbatim(first["quote"])}</blockquote>'
                f'<p class="caption">{escape(check_words(first))} Claim {escape(claim_id)}.</p>{said("Boundary", first["boundary"])}{derived}</li>')
            continue
        lines = [f'<p class="plate-source-title"><a href="{escape(url)}">{verbatim(title)}</a></p>', f'<p class="caption">{verbatim(publisher)}, published {escape(published)}.{dated}</p>']
        if same["quote"]:
            lines.append(f'<blockquote class="plate-quote">{verbatim(first["quote"])}</blockquote>')
        if same["check"]:
            lines.append(f'<p class="caption">{escape(check_words(first))}</p>')
        if same["boundary"]:
            lines.append(said("Boundary", first["boundary"]))
        if same["derived"] and first.get("derived"):
            lines.append(said("Arithmetic", first["derived"]))
        extra = [(label, field) for label, field in (("Value year", "year"), ("Quote", "quote"), ("Arithmetic", "derived")) if not same[field] and any(r.get(field) for r in rs)]
        runs = {}
        for claim_id, r in zip(ids, rs):
            runs.setdefault((None if same["boundary"] else r["boundary"], None if same["check"] else check_words(r)), []).append(claim_id)
        bodies = []
        for (boundary, check), members in runs.items():
            words = " ".join(t for t in (f"Boundary: {boundary}" if boundary else "", check or "") if t)
            rows = [f'<tr class="source-run"><th scope="rowgroup" colspan="{3 + len(extra)}"><span>{escape(words)}</span></th></tr>'] if words else []
            for claim_id in members:
                r, claim = receipts[claim_id], claims[claim_id]
                cells = "".join(f'<td>{verbatim(r.get(field) or "") if field == "quote" else escape(str(r.get(field) or ""))}</td>' for _, field in extra)
                rows.append(f'<tr id="{prefix}-source-{escape(claim_id)}" data-status="{r["status"]}"><th scope="row"{anchor(claim_id)}>{escape(claim_id)}</th>'
                            f'<td>{escape(measure_of(claim))}</td><td>{escape(figure_of(claim))}</td>{cells}</tr>')
            statuses = {receipts[c]["status"] for c in members}
            status = f' data-status="{next(iter(statuses))}"' if len(statuses) == 1 else ""
            bodies.append(f'<tbody{status}>{"".join(rows)}</tbody>')
        head = "".join(f'<th scope="col">{label}</th>' for label in ("Claim", "Measure", "Figure", *(label for label, _ in extra)))
        table = (f'<div class="table-scroll" tabindex="0" role="group" aria-label="Claims from {verbatim(title)}"><table class="data-table source-claims">'
                 f'<thead><tr>{head}</tr></thead>{"".join(bodies)}</table></div>')
        if len(ids) > OPEN_ROWS:
            table = f'<details class="disclosure source-more"><summary>{plural(len(ids), "claim")} from this source</summary>{table}</details>'
        items.append(f'<li class="source-doc">{"".join(lines)}{table}</li>')
    return f'<ol class="plate-sources">{"".join(items)}</ol>'


def census_html(receipts, on_plates=None):
    """A Sources page's census (DIRECTION-R2 3.14): the distinct claims behind its plates and its text, their documents and publishers in a line, and the
    verified and partly verified split as one bar, each part labeled at its own end with its status square, word and count; the hub counts each page's row
    the same way. The bar is for the eye; the words under it hold every number."""
    partly = sum(r["status"] == "partly" for r in receipts.values())
    parts = [(k, n, word) for k, n, word in (("v", len(receipts) - partly, "verified"), ("p", partly, "partly verified")) if n]
    docs, publishers = len({doc_key(r) for r in receipts.values()}), len({r["publisher"] for r in receipts.values()})
    bar = "".join('<span class="census-%s" style="flex-grow:%d"></span>' % (k, n) for k, n, _ in parts)
    key = "".join('<span><span class="st st-%s"></span> <b>%s</b> %s</span>' % (k, f"{n:,}", word) for k, n, word in parts)
    split = f" ({on_plates:,} in charts and tables, {len(receipts) - on_plates:,} in the text)" if on_plates is not None and 0 < on_plates < len(receipts) else ""
    # One document holding over a quarter of the figures says so, so a long run of one dataset's rows is not read as the page's whole record (system critic 8).
    counts = {}
    for r in receipts.values():
        counts[doc_key(r)] = counts.get(doc_key(r), 0) + 1
    big_key, big = max(counts.items(), key=lambda kv: kv[1], default=(None, 0))
    heavy = (f' <span class="census-note">{big:,} of them come from one document, {verbatim(big_key[1])}.</span>'
             if len(receipts) >= 40 and big * 4 > len(receipts) else "")
    return (f'<div class="census"><p class="census-line">{plural(len(receipts), "sourced figure")} on this page{split}, from {plural(docs, "document")} and '
            f'{plural(publishers, "publisher")}.{heavy}</p><div class="census-bar" aria-hidden="true">{bar}</div><p class="census-key">{key}</p></div>')


TAB_LINK = re.compile(r'<a\b(?P<attrs>[^>]*)\bhref="#(?P<id>[\w-]+)"[^>]*>(?P<inner>.*?)</a>', re.S)
PAGE_NAV = re.compile(r'<nav class="(?:section-strip|toc)\b.*?</nav>', re.S)


def plate_groups(text, plates):
    """Each plate's tab, or its section on a page with a section rail, in the page's order: a plate belongs to the last panel its page's strip or rail names
    that opens before it; a plate in the agenda, before every panel, is in "Questions". A page with none of these gives an unnamed group. Returns {label: [plate, ...]}."""
    opens = []
    for nav in PAGE_NAV.finditer(text or ""):
        for link in TAB_LINK.finditer(nav[0]):
            name = re.search(r'<span class="tab-name">(.*?)</span>', link["inner"], re.S)
            label = " ".join(unescape(re.sub(r"<[^>]+>", "", name[1] if name else link["inner"])).split())
            at = text.find(f'id="{link["id"]}"')
            if "data-not-tab" not in link["attrs"] and label and at >= 0:
                opens.append((at, label))
    agenda = re.search(r'<section class="(?:[^"]*\s)?agenda[\s"]', text or "")
    if agenda:  # the agenda's faces come before every tab, so their plates take the agenda's name, not an unnamed group
        opens.append((agenda.start(), "Questions"))
    groups = {}
    for plate in plates:
        at = (text or "").find(f"<!-- plate:{plate} -->")
        groups.setdefault(next((label for start, label in sorted(opens, reverse=True) if start < at), ""), []).append(plate)
    return groups


QUESTION = re.compile(r'<a\b[^>]*\bhref="#face-[\w-]+"[^>]*>(?P<q>.*?)</a>\s*<p\b[^>]*\bdata-answer="(?P<plate>[\w-]+)"', re.S)


def rail_label(summary, questions):
    """What a plate's entry in a Sources page's rail says: the agenda question it answers, else its title to the first comma, semicolon or colon."""
    if summary["id"] in questions:
        return questions[summary["id"]]
    return re.split(r"[,;:] ", summary["title"], maxsplit=1)[0]


def az_key(title):
    return re.sub(r"^(?:the|a|an)\s+", "", " ".join(unescape(str(title)).split()).casefold())


def documents_az(summaries):
    """Every document the page's plates cite, A to Z by title, once each, with a link to its first figure on each plate that uses it."""
    docs = {}
    for s in summaries:
        for claim_id, r in s["receipts"].items():
            uses = docs.setdefault(doc_key(r), {"r": r, "plates": {}})["plates"]
            uses.setdefault(s["id"], (s.get("eyebrow") or s["title"], claim_id))
    rows = []
    for d in sorted(docs.values(), key=lambda d: (az_key(d["r"]["title"]), d["r"]["url"])):
        r = d["r"]
        used = ", ".join(f'<a href="#{plate}-source-{escape(claim_id)}">{escape(name)}</a>' for plate, (name, claim_id) in d["plates"].items())
        rows.append(f'<li><p class="plate-source-title"><a href="{escape(r["url"])}">{verbatim(r["title"])}</a></p>'
                    f'<p class="caption">{verbatim(r["publisher"])}, published {escape(r["published"])}. On {used}.</p></li>')
    return (f'<section class="sources-az" id="documents-az" aria-labelledby="documents-az-title"><h2 id="documents-az-title">Documents A to Z</h2>'
            f'<p class="caption">{plural(len(rows), "document")}. Follow the links to see where each source is used.</p><ol class="az-list">{"".join(rows)}</ol></section>')


def sources_region(page, summaries, claims, files, text=""):
    """A page's plates on its Sources page, in the page's order: one line for them all, then a section per plate with its line, a way back to it, its files,
    and its receipts by document. text is the page itself, whose strip or rail names the tabs the rail groups plates by. Returns (the census, the rail's
    plates by tab, the sections, the documents A to Z)."""
    here = posixpath.join(posixpath.dirname(page), "sources")
    back = posixpath.relpath(page, here).removesuffix("index.html")
    to = lambda rel: posixpath.relpath(rel, here)  # noqa: E731
    anchored, sections = set(), []
    for s in summaries:
        plate, receipts = s["id"], s["receipts"]
        named = sorted({files[c] for c in receipts if c in files})
        claim_files = listed([f'<a href="{to(f"data/claims/{n}")}">{n}</a>' for n in named]) if named else ""
        eyebrow = f'<p class="eyebrow">{escape(s["eyebrow"])}</p>' if s.get("eyebrow") else ""
        sections.append(
            f'<section class="sources-plate" id="{plate}" aria-labelledby="{plate}-sources-title">{eyebrow}<h3 id="{plate}-sources-title">{escape(s["title"])}</h3>'
            f'<p class="caption">{escape(tally_words(receipts))} <a href="{back}#{plate}">Open chart</a>. Data: <a href="{to(f"data/plates/{plate}.json")}">{plate}.json</a>'
            f'{f", with its claims in {claim_files}" if claim_files else ""}.</p>{documents_html(plate, receipts, claims, anchored)}</section>')
    every = {c: r for s in summaries for c, r in s["receipts"].items()}
    by_id = {s["id"]: s for s in summaries}
    questions = {m["plate"]: " ".join(unescape(re.sub(r"<[^>]+>", "", m["q"])).split()) for m in QUESTION.finditer(text or "")}
    rail = []
    for label, plates in plate_groups(text, [s["id"] for s in summaries]).items():
        items = "".join(f'<li><a href="#{p}">{escape(rail_label(by_id[p], questions))}</a></li>' for p in plates)
        head = f'<p class="rail-group">{escape(label)}</p>' if label else ""
        rail.append(f'{head}<ul class="rail-list">{items}</ul>')
    body = (f'<section class="sources-plates" id="plates" aria-labelledby="plates-title"><h2 id="plates-title">Sources by chart</h2>'
            f'<p class="caption">{escape(tally_words(every))}</p>\n' + "\n".join(sections) + "\n</section>")
    marked = {c: {"status": claims[c]["status"], "url": claims[c]["source"]["url"], "title": claims[c]["source"]["title"], "publisher": claims[c]["source"]["publisher"],
                  "published": us_date(claims[c]["source"].get("published"))} for c in cited(text or "", claims) if c in claims and c not in every}
    return census_html({**every, **marked}, len(every)), "\n".join(rail), body, documents_az(summaries)


def facts_html(rows, data, key):
    """What the detail panel says about the default row, before and without scripts."""
    parts = []
    if len(rows) > 1:
        lead = data["plot"].get("highlight")
        several = len({r.get("series") for r in rows}) > 1  # twin of plate.js: orange picks the selected series out of several
        parts.append('<ul class="plate-values">' + "".join(
            f'<li><span class="plate-square{" is-hollow" if r.get("hollow") else ""}{" is-on" if several and lead and r.get("series") == lead else ""}"></span><strong>{escape(r["display"])}</strong><span>{escape(r.get("name") or r.get("series") or "")}</span></li>' for r in rows) + "</ul>")
    if data["plot"].get("pair") and rows:
        parts.append(pair_strip(data["rows"], key, data["plot"], rows[0].get("year")))
    for r in rows:
        if r.get("segments"):
            counted = [(i, p) for i, p in enumerate(r["segments"]) if not p.get("at") or r.get("when") in p["at"]]  # twin of plate.js: only what this stop counts
            total = sum(p.get("value") or 0 for _, p in counted) or 1
            # On a meter the window draws each part in the ink the plot gives it, and says measured or modeled in words (ai critic 6); elsewhere hollow is modeled.
            ink = (lambda i, p: f" is-part is-p{min(i, 2) + 1}") if data["plot"]["type"] == "meter" else (lambda i, p: " is-hollow" if p.get("hollow") else "")
            parts.append('<div class="plate-segments">' + "".join(
                f'<span class="plate-seg{ink(i, p)}" style="flex-grow:{round((p.get("value") or 0) / total, 4)}"></span>' for i, p in counted) + "</div>")
            parts.append('<ul class="plate-values">' + "".join(
                f'<li><span class="plate-square{ink(i, p)}"></span><strong>{number(rounded(p["value"]))} {escape(r["unit"])}</strong><span>{escape(p["label"])}, {escape(p.get("word") or ("modeled" if p.get("hollow") else "measured"))}</span></li>' for i, p in counted if p.get("value") is not None) + "</ul>")
            break
    # Twin of plate.js factNodes: the figures beside this one open on request with how it was reached, so the window is the same height before and after scripts
    # run (CLS); every one of them is also in the Table, with its claim and status.
    beside = [f'{a["label"]}: {a["display"]}' for a in data.get("also") or [] if not a.get("at") or a["at"] == key]  # print shows these once, under the Table
    notes = [*(f"Assumption: {t}" for t in dict.fromkeys(r["note"] for r in rows if r.get("note"))),
             *(f"Equation: {t}" for t in dict.fromkeys(r["equation"] for r in rows if r.get("equation"))),
             *dict.fromkeys(r["detail"] for r in rows if r.get("detail")), *(data.get("details") or [])]
    if beside or notes:
        word = "How this is modeled" if any(r.get("hollow") or r.get("note") or r.get("equation") for r in rows) else "About this figure"
        parts.append(f'<details class="plate-more"><summary>{word}</summary>' + "".join(f'<p class="caption is-also">{escape(t)}</p>' for t in beside)
                     + "".join(f'<p class="caption">{escape(t)}</p>' for t in notes) + "</details>")
    return "".join(parts)


def also_items(ctx, items, at):
    out = []
    for item in items:
        name = item.get("label") or "?"
        claim = usable(ctx, f"also {name}", item.get("claim"))
        text = value_text(claim.get("value"), claim.get("low"), claim.get("high")) or (item.get("gap") or NO_MEASUREMENT)
        unit = (ctx.plot.get("units") or {}).get(claim.get("unit"), claim.get("unit") or "")
        display = fill(ctx.plate, "also", item.get("say") or "{display}", {"display": f"{text} {unit}".strip(), "text": text, "unit": unit, "year": claim.get("year") or ""})
        limit = limit_of(ctx, f"also {name}", claim)
        if claim["status"] == "partly":
            display += f" Limit: {limit}"
        out.append(compact({"at": at, "label": own_text(ctx.plate, "also label", name), "display": display, "claim": claim["id"]}))
        ctx.plate_cites.add(claim["id"])
    return out


def foot_html(ctx, context):
    parts = []
    for item in ctx.defn.get("foot") or []:
        text = fill(ctx.plate, "foot", item["text"], context) if item.get("text") else ""
        link = f' <a href="{escape(item["href"])}">{escape(own_text(ctx.plate, "foot", item.get("link") or item["href"]))}</a>' if item.get("href") else ""
        parts.append(f'<p class="caption plate-foot">{escape(text)}{link}</p>')
    return "".join(parts)


def readout_html(head):
    """The big number stands alone; its range sits in small type beside it."""
    big, paren, rest = (head["text"] or "").partition(" (")
    if paren:  # twin of plate.js paint: the range on its own line, the unit on the figure's
        small = f'<span class="readout-range">({escape(rest)}</span>' + (f' <span class="readout-u">{escape(head["unit"])}</span>' if head["unit"] else "")
    else:
        small = escape(head["unit"] if head["text"] else head["display"])
    return (f'<p class="readout{" is-long" if len(big) >= 9 else ""}" style="--chars:{max(1, len(big))}"><span class="readout-value">{escape(big)}</span> '  # plate.js sets the same length
            f'<span class="readout-unit">{small}</span></p>')


def countdown_head(head, plot):
    """A countdown's selected row as its readout says it: days left from the build day, or Passed, or Today, with its date; a row with no date as it is."""
    if not head.get("date"):
        return head
    n = (countdown.day(head["date"], "date") - countdown.day(plot["from"], "plot.from")).days
    return {**head, "text": f'{f"{n:,}" if n > 0 else "Passed" if n else "Today"} ({head["due"]})', "unit": ("day" if n == 1 else "days") if n > 0 else ""}


def evidence_html(plate, rows, also, key, receipts):
    """Twin of plate.js evidence(): the default selection's claims counted by status, then one chip per publisher with its count, written by the build so the
    window has its final height at the first paint. Hidden without scripts, where the Table holds every claim and its status."""
    ids = [c for r in rows for c in [r.get("claim"), *(r.get("cites") or [])] if c] + [a["claim"] for a in also if not a.get("at") or a["at"] == key]
    claims = [c for c in dict.fromkeys(ids) if c in receipts]
    if not claims:
        return ""
    glyph = lambda status: f'<span class="{"st st-p" if status == "partly" else "st st-v"}" aria-hidden="true"></span>'
    tally, groups = {"verified": 0, "partly": 0}, {}
    for c in claims:
        tally[receipts[c]["status"]] += 1
        groups.setdefault(receipts[c]["short"].split(": ")[-1], []).append(c)
    counts = " ".join(f'<span class="plate-evidence-count">{glyph(s)}{n} {STATUS_WORD[s]}</span>' for s, n in tally.items() if n)
    chips = "".join(f'<button type="button" class="receipt" data-claims="{escape(" ".join(group))}" aria-expanded="false" aria-controls="{plate}-receipt">'
                    f'{glyph("partly" if any(receipts[c]["status"] == "partly" for c in group) else "verified")}{escape(name)}{f", {len(group)}" if len(group) > 1 else ""}</button>'
                    for name, group in groups.items())
    return f'<p class="plate-evidence-line">{counts}</p><div class="plate-chips">{chips}</div>'


def plate_block(defn, claims, models=None):
    """Returns the HTML that goes between a plate's markers, and a short summary for bench rows."""
    plate = defn.get("id")
    if not (isinstance(plate, str) and vp.SLUG.fullmatch(plate)):
        raise BuildError(f"plate id must be kebab case: {plate!r}")
    kind = (defn.get("plot") or {}).get("type")
    if kind not in PLOT_KINDS:
        raise BuildError(f"plate {plate}: plot.type must be one of {sorted(PLOT_KINDS)}")
    if not defn.get("title"):
        raise BuildError(f"plate {plate}: needs a title, written as the finding at the default setting")
    if (defn["plot"].get("count")):
        defn = {**defn, "controls": [*(defn.get("controls") or []), {"type": "segmented", "name": f"{plate}-plot", "label": "View", "default": "ruler", "auto": True,
                                                                     "options": [{"value": "ruler", "label": "Energy ranges"}, {"value": "count", "label": "Prompt equivalents"}]}]}
    for control in defn.get("controls") or []:
        check_control(plate, control)
    if kind == "bars" and defn.get("by"):
        raise BuildError(f"plate {plate}: bars cannot change rows with a setting; a ladder keeps a missing row's place")
    if kind in ("instrument", "matrix") and defn.get("by"):
        raise BuildError(f"plate {plate}: a {kind} does not take a by control")
    ctx = SimpleNamespace(defn=defn, plate=plate, plot=defn["plot"], claims=claims, env={}, sources={}, cites={}, reader=set(), stands={}, stops=stops_of(defn), plate_cites=set(defn.get("cites") or []))
    plate_env(ctx, models or {})
    rows = matrix_rows(ctx) if kind == "matrix" else expand_rows(ctx)
    plot = finish_plot(ctx, rows)
    if any(spec.get("pair") for spec in defn.get("rows") or []):
        plot["pair_names"] = pair_members(defn)
    stop = default_stop(defn)
    now = [r for r in rows if not r.get("when") or r["when"] == stop]
    keys = list(dict.fromkeys(r["key"] for r in rows))
    if defn.get("default") is not None:
        default = str(defn["default"])
    elif kind in LINE_KINDS and plot.get("select") != "point":
        lead = [r for r in now if r.get("series") == plot.get("highlight")] or now
        default = str(max(r["x"] for r in lead))
    else:
        default = now[0]["key"]
    if default not in keys or not any(r["key"] == default for r in now):
        raise BuildError(f"plate {plate}: default {default!r} has no row at the default setting")

    specs = {s.get("id"): s for s in defn["rows"] if s.get("id")}
    view = ClaimView(claims, defn["plot"].get("units"))
    fields_spec = {name: ({"formula": spec} if isinstance(spec, str) else spec) for name, spec in (defn.get("fields") or {}).items()}
    for r in rows:
        values = plate_field_values(ctx, r, fields_spec)
        if values:
            r["fields"] = values
        spec = specs.get(r["key"], {})
        if spec.get("cols"):
            r["cols"] = {name: own_text(plate, "cols", text) for name, text in spec["cols"].items()}
        if plot.get("panels") and r.get("panel"):
            r["name"] = next(p["label"] for p in plot["panels"] if p["id"] == r["panel"])
    readings = {}
    env_words = {name: Branch(value) if isinstance(value, dict) else Fig(value) if isinstance(value, (int, float)) else value if value is not None else "" for name, value in ctx.env.items()}
    for control in defn.get("controls") or []:
        env_words[control["name"]] = control_words(control)
    band_at = {(scope.get("id"), x): (lo, hi) for scope in [plot, *(plot.get("panels") or [])] for x, lo, hi, _ in scope.get("band") or []}

    def fields_of(r):
        low, high = band_at.get((r.get("panel"), r.get("x")), ("", ""))
        return {**row_fields(defn, r, specs.get(r["key"], {}).get("boundary"), claims), **(r.get("fields") or {}),
                "band_low": number(low) if low != "" else "", "band_high": number(high) if high != "" else ""}

    by_key = {}
    for r in rows:
        if r["key"] not in by_key and (not r.get("when") or r["when"] == stop):
            by_key[r["key"]] = fields_of(r)
    words_template = defn.get("reading_words") or "{label}, {column}: {display}."
    default_template = {"lines": "{series}: {display}, {year}.", "multiples": "{series}: {display}, {year}.", "matrix": "{label}, {column}: {display}, {year}. {boundary} {evidence}"}.get(kind) or "{label}: {display}, {year}. {boundary} {evidence}"
    live_names = set(fields_spec) | set(ctx.sources) | {c["name"] for c in defn.get("controls") or []} | {s["id"] for s in defn["rows"] if s.get("formula") is not None and s.get("id")}
    for r in rows:
        fields = fields_of(r)
        if r.get("words"):
            r["reading"] = fill(plate, "reading", words_template, fields)
            continue
        context = {**fields, **env_words, **by_key, "c": view}  # a setting named boundary outranks the boundary sentence
        template = defn.get("reading") if defn.get("reading") and (kind != "instrument" or r.get("f")) else default_template
        text = tidy(fill(plate, "reading", template, context))
        if r.get("limit") and r["limit"] not in text:
            text += f" Limit: {r['limit']}"
        r["reading"] = text
        if r.get("f") or fields_spec or template_names(template) & live_names:
            own = {name: Live(name) for name in live_names}
            if r.get("f"):
                own.update({name: Live(name) for name in ("display", "text", "value", "low", "high")})
            r["t"] = tidy(fill(plate, "reading", template, {**context, **own}))
    lead_key = default if default in by_key else next(iter(by_key))
    lead = by_key[lead_key]
    context = {**lead, **env_words, **{k: v for k, v in by_key.items() if k not in lead}, "c": view}
    if defn.get("reading_group"):
        slugs = [p["id"] for p in plot.get("panels") or []] or [m.get("id") for s in defn["rows"] for m in s.get("pair") or []]
        gap = defn.get("gap") or NO_MEASUREMENT
        group_of = lambda r: "|".join([r["key"], r.get("series") or "" if plot.get("panels") else "", r.get("when") or ""])
        groups = {}
        for r in rows:
            groups.setdefault(group_of(r), []).append(r)
        for name, members in groups.items():
            fields = {**{s: gap for s in slugs}, **row_fields(defn, members[0], None, claims), **(members[0].get("fields") or {}), **{(r.get("slug") or r.get("panel")): r["text"] or gap for r in members}, "c": view}
            own = (defn.get("reading_for") or {}).get(members[0].get("series"))  # a sentence only one series can carry
            text = tidy(fill(plate, "reading_group", own or defn["reading_group"], fields))
            for r in members:
                if r.get("limit") and r["limit"] not in text:
                    text += f" Limit: {r['limit']}"
            # A row every stop counts: plate.js asks by the stop it is at.
            readings.update(dict.fromkeys([f"{name}{each}" for each in sorted(ctx.stops)] if ctx.stops and not members[0].get("when") else [name], text))
        for r in rows:
            r.pop("reading", None)
    for r in rows:
        r.pop("slug", None)
    tail = ""
    if kind in LINE_KINDS:
        kinds = sorted({EVIDENCE_LABEL.get(claims[r["claim"]]["source"].get("kind"), "Source") for r in rows if r.get("claim")})
        checked = "partly verified" if any(claims[r["claim"]]["status"] == "partly" for r in rows if r.get("claim")) else "verified against the source"
        tail = fill(plate, "tail", defn["tail"], context) if defn.get("tail") else " ".join(filter(None, [sentence(defn.get("boundary")), f"{' and '.join(kinds)}, {checked}."]))
    elif defn.get("tail"):
        tail = fill(plate, "tail", defn["tail"], context)

    also = also_items(ctx, defn.get("also") or [], None)
    for spec in defn["rows"]:
        also += also_items(ctx, spec.get("also") or [], spec.get("id"))
    title = fill(plate, "title", defn["title"], context)
    if len(title) > TITLE_WARN:
        print(f"warning: plate {plate}: the title is {len(title)} characters, past {TITLE_WARN}; at 1440 it runs over four lines in the claim column", file=sys.stderr)
    paragraphs = "".join(f"<p>{escape(fill(plate, 'text', t, context))}</p>" for t in defn.get("text") or [])
    subtitle = f'<p class="caption">{escape(fill(plate, "subtitle", defn["subtitle"], context))}</p>' if defn.get("subtitle") else ""
    foot = foot_html(ctx, context)
    ctx.plate_cites |= view.used
    receipts = {}

    def receipt_of(claim_id, row=None):
        claim = claims.get(claim_id)
        if claim is None:
            raise BuildError(f"plate {plate}: names unknown claim {claim_id}")
        source = claim["source"]
        limit = (row or {}).get("limit") if (row or {}).get("claim") == claim_id else limit_of(ctx, claim_id, claim)
        series = (row or {}).get("series") if (row or {}).get("claim") == claim_id and (row or {}).get("x") is not None else None
        hollow = (row or {}).get("hollow") if (row or {}).get("claim") == claim_id else (source.get("kind") == "model" or None)
        return compact({
            "short": f'{series}: {short_name(source["publisher"])}' if series else short_name(source["publisher"]), "title": source["title"], "publisher": source["publisher"], "url": source["url"], "kind": source.get("kind"),
            "published": us_date(source.get("published")), "year": claim.get("year"), "boundary": claim["boundary"], "quote": claim["quote"],
            "derived": claim.get("derived"), "status": claim["status"], "limit": limit if claim["status"] == "partly" else claim.get("limit"), "hollow": hollow,
        })
    for r in rows:
        if r.get("claim"):
            receipts.setdefault(r["claim"], receipt_of(r["claim"], r))
        for claim_id in r.get("cites") or []:
            receipts.setdefault(claim_id, receipt_of(claim_id))
    for claim_id in sorted(ctx.plate_cites):
        receipts.setdefault(claim_id, receipt_of(claim_id))

    def measure(node):  # a page script's claims by setting (dc-climate-counties): each id becomes [id, value, low, high], and must be a receipt already
        if isinstance(node, dict):
            return {k: measure(v) for k, v in node.items()}
        if isinstance(node, list):
            return [measure(v) for v in node]
        if isinstance(node, str) and vp.CLAIM_ID.fullmatch(node):
            if node not in receipts:
                raise BuildError(f"plate {plate}: measures names {node}, which no row cites: add it to a row's cites")
            return [node, claims[node].get("value"), claims[node].get("low"), claims[node].get("high")]
        return node
    block_rows = [compact(r) for r in rows]
    data = compact({
        "id": plate, "plot": plot, "by": defn.get("by"), "default": default, "not_counted": own_text(plate, "not_counted", defn.get("not_counted") or NOT_COUNTED),
        "tail": tail or None, "rows": block_rows, "receipts": receipts, "env": {k: v for k, v in ctx.env.items() if k in ctx.sources} or None, "sources": ctx.sources or None, "stands": ctx.stands or None,
        "fields": {name: [spec["formula"], spec.get("digits")] for name, spec in fields_spec.items()} or None, "setting": setting_data(defn) or None, "readings": readings or None,
        "also": also or None, "cites": sorted(ctx.plate_cites) or None, "details": [own_text(plate, "details", t) for t in defn.get("details") or []] or None,
        "measures": measure(defn["measures"]) if defn.get("measures") else None,
        "print_foot": own_text(plate, "print_foot", defn["print_foot"]) if defn.get("print_foot") else None,  # its own line on paper, else plate.js says no comparison decides a proposal
    })
    alt = {**data, "alt": f"{title} The table holds every value.", "stops_now": {c["name"]: control_default(c) for c in defn.get("controls") or []}}
    now_full = [r for r in rows if not r.get("when") or r["when"] == stop]
    if kind in RULER_KINDS or kind == "meter":
        plot_html = ladder_html(alt, now_full)
    elif kind == "lines":
        plot_html = lines_svg(alt, now_full)
    elif kind == "multiples":
        plot_html = multiples_svg(alt, now_full)
    elif kind == "instrument":
        plot_html = instrument_html(alt, now_full, defn)
    elif kind == "countdown":
        plot_html = countdown.html(plate, now_full, plot)
    else:
        plot_html = matrix_html(alt, defn)

    default_rows = [r for r in now_full if r["key"] == default]
    highlight = plot.get("highlight")
    head = next((r for r in default_rows if r.get("series") == highlight), default_rows[0])
    checked = head.get("fields") or {}  # a checked pair's readout is how far off it ran
    panelled = plot.get("panels") and plot.get("highlight_by")
    focus = [r for r in default_rows if r.get("series") == highlight] if panelled else default_rows
    speak = [r for r in focus if r.get("series") == highlight] if plot.get("highlight_by") else focus
    group_reading = readings.get("|".join([default, (highlight or "") if plot.get("panels") else "", stop or ""]))
    reading = group_reading or " ".join(r["reading"] for r in speak if r.get("reading"))
    reading += f" {tail}" if tail else ""
    log_note = '<p class="caption">Each mark is ten times the last.</p>' if plot.get("scale") == "log" and kind in RULER_KINDS else ""
    eyebrow = f'<p class="eyebrow">{escape(own_text(plate, "eyebrow", defn["eyebrow"]))}</p>' if defn.get("eyebrow") else ""
    variant = defn.get("variant")
    if variant is not None and variant not in VARIANTS:
        raise BuildError(f"plate {plate}: variant must be one of {sorted(VARIANTS)}; leave it out and plate.js reads it from where the plate sits")
    # A title and an answer that follow the settings: their templates pass the figure rule, and the build writes the answer at the defaults.
    keys_now = {r["key"]: r for r in reversed(now_full)}  # the first row of each key at the default stop
    formula_ids = {s["id"] for s in defn["rows"] if s.get("formula") is not None and s.get("id")}
    templates = {field: check_state_template(ctx, field, defn[field], set(keys_now), set(fields_spec), formula_ids) for field in ("title_template", "answer") if defn.get(field)}
    answer = tidy(fill(plate, "answer", templates["answer"], state_context(fields_of(head), env_words, by_key, keys_now))) if "answer" in templates else None
    frac = head.get("frac")
    spot = f' style="--at:{frac}"' if frac is not None else ""
    needs_needle = kind in ("ladder", "meter") and frac is not None and not plot.get("pair") or kind in LINE_KINDS and plot.get("select") != "point"
    # The Sources page holds each receipt in full; the plate's scripts build the evidence line and a receipt's short card from these, so every limit and the link travel with it.
    light_receipts = {claim_id: compact({"short": r["short"], "title": r["title"], "status": r["status"], "limit": r.get("limit"), "url": r["url"], "published": r.get("published"), "year": r.get("year")})
                      for claim_id, r in receipts.items()}
    # The first paint is the live arrangement (CLS, every critic): the plot's switch in the bar, the key under the plot (with the ruler's caption where the ruler
    # redraws itself), the settings shown under the js class, the evidence line for the default selection, the readout's length, and the typed-figure note.
    # plate.js then fills and wires what is there; without scripts the same parts read in the same order, and the script-only ones stay hidden.
    switch = plot.get("switch") and controls_html(defn, only=plot["switch"])
    views = (f'<div class="plate-bar" data-js>{f"""<div class="plate-switch">{switch}</div>""" if switch else ""}<div class="plate-views" role="group" aria-label="View">'
             '<button type="button" data-view="chart" aria-pressed="true">Chart</button><button type="button" data-view="table" aria-pressed="false">Table</button></div></div>')
    seat = lambda name: f'<div class="plate-switch" data-js>{controls_html(defn, only=plot[name])}</div>' if plot.get(name) else ""  # a switch that heads or foots the plot
    foot_line = f'<div class="plate-scale">{seat("foot_switch")}<ul class="legend plate-legend">{SPREAD_KEY}</ul></div>' if plot.get("foot_switch") else ""
    fit_note = log_note if plot.get("fit") == "data" else ""  # plate.js hides it in Count view and keeps it under the axis
    typed = any(c.get("type") in ("range", "number") for c in defn.get("controls") or [])
    link_note = '<p class="caption plate-link-note" data-js>Figures you type stay on this screen: the link in Copy reading leaves them out.</p>' if typed else ""
    variant_attr = f' data-variant="{variant}"' if variant else ""
    block = "\n".join([
        f'<figure class="plate{" plate-fit" if defn.get("fit") else ""}{" is-compact" if defn.get("compact") else ""}{" has-switch" if switch else ""} has-under" id="{plate}" data-plate="{plate}" data-kind="{kind}"{variant_attr} aria-labelledby="{plate}-title">',
        f'<div class="plate-claim">{eyebrow}<h3 class="plate-title" id="{plate}-title">{escape(title)}</h3>'
        f'{subtitle}{"" if fit_note else log_note}{paragraphs}{controls_html(defn, skip=[plot.get(name) for name in ("switch", "head_switch", "foot_switch")])}{foot}</div>',
        views,
        f'<div class="plate-plot{"" if needs_needle else " no-needle"}"{spot}>{plot_html}</div>',
        f'<div class="plate-under">{fit_note}{legend_html({**data, "plot": plot})}{seat("head_switch")}</div>{foot_line}',
        '<div class="plate-detail">',
        f'{readout_html({**head, "text": checked["diff"], "unit": checked["diff_unit"]} if "diff" in checked else countdown_head(head, plot) if kind == "countdown" else head)}<p class="reading">{escape(reading)}</p>'
        f'<div class="plate-facts">{facts_html(focus, data, default)}</div>'
        f'<details class="chart-evidence" data-js><summary>Sources for this selection</summary>'
        f'<div class="plate-evidence" data-js>{evidence_html(plate, focus, also, default, receipts)}</div><div class="plate-receipt" id="{plate}-receipt" hidden></div></details>'
        '<div class="plate-actions" data-js><button type="button" class="button button-secondary" data-copy>Copy reading</button>'
        f'<button type="button" class="button button-secondary" data-reset hidden>Back to the starting point</button><p class="caption plate-status" id="{plate}-status" role="status"></p></div>'
        f'{setting_line(defn)}{link_note}',
        '</div>',
        f'<div class="plate-view" data-view="table"><p class="label">Table</p>{table_html(defn, data, re.split(r"(?<=[.]) ", reading)[0])}</div>',
        collar_html(plate, str(defn.get("page") or ""), receipts, kind in LINE_KINDS),
        '<output class="sr-only" aria-live="polite" aria-atomic="true"></output>',
        '</figure>',
        f'<script type="application/json" id="plate-data-{plate}">{inline_json({**data, "receipts": light_receipts, **templates})}</script>',
    ])
    return block, {"id": plate, "reading": reading, "readout": head["text"] or "", "unit": head["unit"], "frac": frac, "title": title, "answer": answer,
                   "eyebrow": own_text(plate, "eyebrow", defn["eyebrow"]) if defn.get("eyebrow") else None, "receipts": receipts, "claims": row_ids(head)}


def region(page, name, block, where):
    start, end = f"<!-- {name} -->", f"<!-- /{name} -->"
    if page.count(start) != 1 or page.count(end) != 1 or page.index(end) < page.index(start):
        raise BuildError(f"{where} must hold one {start} and one {end}, in that order")
    return f"{page[:page.index(start) + len(start)]}\n{block}\n{page[page.index(end):]}"


def inject(page, plate, block):
    return region(page, f"plate:{plate}", block, f"plate {plate}: its page")


def claim_files(site):
    """Each shipped claim's file name, for the Sources pages' data links."""
    return {c["id"]: path.name for path in sorted((Path(site) / "data" / "claims").glob("*.json")) for c in json.loads(path.read_text(encoding="utf-8")).get("claims") or []}


def bench_html(summary, page, target):
    """A ruled row on another page: the plate's default Reading, its figure on a thin ruler, and a link to it."""
    href = f'{posixpath.relpath(target, posixpath.dirname(page) or ".")}#{summary["id"]}'
    ruler = f'<span class="bench-ruler" style="--x:{summary["frac"]}"></span>' if summary["frac"] is not None else ""
    figure = f'<span class="bench-value">{escape(summary["readout"])}</span> <span class="bench-unit">{escape(summary["unit"])}</span>' if summary["readout"] else ""
    # Its figure's claims and their status, linked to the plate's Sources page as a Table cell links them (the hard line; resource-use critic 2, data-centers 11).
    sources = posixpath.relpath(f'{posixpath.dirname(target) or "."}/sources', posixpath.dirname(page) or ".")
    refs = claim_refs(summary.get("claims") or [], {"id": summary["id"], "receipts": summary["receipts"]}).replace('href="sources/#', f'href="{sources}/#')
    claims = f'<p class="bench-claims caption">{refs}</p>' if refs else ""
    return (f'<div class="bench-row"><div class="bench-figure">{figure}{ruler}</div><div class="bench-body"><p class="bench-reading">{escape(summary["reading"])}</p>'
            f'{claims}<p class="bench-link"><a href="{escape(href)}">Open chart</a></p></div></div>')


def poured_text(claim, field):
    text = value_text(claim.get("value"), claim.get("low"), claim.get("high")) or ""
    unit = claim.get("unit") or ""
    return {"text": text, "value": value_text(claim.get("value"), None, None) or "", "unit": unit, "year": str(claim.get("year") or ""), "limit": claim.get("limit") or "", "source": short_name(claim["source"]["publisher"]), "display": f"{text} {unit}".strip(),
            "status": "partly verified" if claim.get("status") == "partly" else claim.get("status") or ""}.get(field)


def pour_figures(page, rel, claims):
    """Fills every element with data-pour from its claim, so a figure in a page's own text cannot drift from it."""
    def one(match):
        tag, attrs, claim_id = match["tag"], match["attrs"], match["id"]
        if claim_id not in claims:
            raise BuildError(f"{rel}: data-pour names unknown claim {claim_id}")
        claim = claims[claim_id]
        field = (re.search(r'data-field="([a-z]+)"', attrs) or [None, "display"])[1]
        text = poured_text(claim, field)
        if text is None:
            raise BuildError(f"{rel}: data-pour {claim_id} has an unknown data-field {field}")
        if field == "limit" and not text:
            raise BuildError(f"{rel}: data-pour {claim_id} has no public limit to print")
        if tag == "a" and field == "source":
            url = escape(claim["source"]["url"])
            attrs = re.sub(r'\shref="[^"]*"', "", attrs) + f' href="{url}"'
        return f"<{tag}{attrs}>{escape(text)}</{tag}>"

    filled = POURABLE.sub(one, page)
    for claim_id in set(vp.POURED.findall(filled)):
        if claims[claim_id].get("status") == "partly" and f'data-pour="{claim_id}" data-field="limit"' not in filled:
            raise BuildError(f'{rel}: data-pour {claim_id} is partly verified, so its limit must be on the page: <span data-pour="{claim_id}" data-field="limit"></span>')
    return filled


# The address's reserved names, and the filters the plate pages keep there (energy-potential.js FILTERS, energy-funding.js CATALOG).
RESERVED_NAMES = {"ask", "tribe", "m", "preset", "add", "q", "state", "type", "stage", "check", "has", "cooling", "status", "agenda"}  # agenda: the chosen face (plate.js initAgenda)
ANSWER = re.compile(r'<(?P<tag>[a-z][a-z0-9]*)(?P<attrs>[^<>]*\sdata-answer="(?P<id>[^"]+)"[^<>]*)>(?P<inner>[^<]*)</(?P=tag)>')


def pour_answers(page, rel, summary_of):
    """Fills each element with data-answer="PLATE" with that plate's answer at its defaults, as plate.js rewrites it on every change. Only words: no markup."""
    def one(match):
        summary = summary_of(match["id"])
        if summary is None:
            raise BuildError(f"{rel}: data-answer names plate {match['id']}, which has no definition")
        if not summary.get("answer"):
            raise BuildError(f"{rel}: data-answer names plate {match['id']}, whose definition has no \"answer\" template")
        return f'<{match["tag"]}{match["attrs"]}>{escape(summary["answer"])}</{match["tag"]}>'
    filled = ANSWER.sub(one, page)
    if filled.count("data-answer=") != len(ANSWER.findall(filled)):
        raise BuildError(f"{rel}: an element with data-answer holds markup; it holds only the answer's words, which this build writes")
    return filled


def page_name(page):
    return re.sub(r"^(\./)?(site/)?", "", str(page).replace("\\", "/"))


def build(site=vp.SITE, page=None):
    """Builds every plate, or one page's, then writes the pages that changed. Nothing is written if any plate fails."""
    site = Path(site)
    claims = load_claims(site)
    only = page_name(page) if page else None
    if only and not (site / only).is_file():
        raise BuildError(f"no page at {only}")
    definitions, models = {}, {}
    for path in sorted((site / "data" / "plates").glob("*.json")):
        rel = f"data/plates/{path.name}"
        try:
            defn = json.loads(path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as error:
            if only:
                continue  # another builder's plate, mid-edit
            raise BuildError(f"{rel}: not valid JSON: {error}") from error
        definitions[path.stem] = defn
        if defn.get("model") and defn["model"] not in models:
            models[defn["model"]] = vp.load_model(defn["model"], site)
    pages, names, built = {}, {}, 0
    summaries, on_page = {}, {}
    for stem, defn in definitions.items():
        rel = f"data/plates/{stem}.json"
        if only and page_name(defn.get("page")) != only:
            continue
        if defn.get("tier") != "T0" or defn.get("schema") != 1:
            raise BuildError(f"{rel}: tier must be T0 and schema 1")
        if defn.get("id") != stem:
            raise BuildError(f"{rel}: id must match the file name")
        target = site / str(defn.get("page"))
        if not target.is_file():
            raise BuildError(f"{rel}: no page at {defn.get('page')}")
        # One address bar: settings, selections, and views on a page need distinct names, and none may take a name the site reserves (docs/PLATE-KIT.md, the address).
        for name in [defn["id"], f'{defn["id"]}-view', *(c.get("name") for c in defn.get("controls") or [])]:
            if name in RESERVED_NAMES or (name.endswith("-view") and name != f'{defn["id"]}-view'):
                raise BuildError(f"{rel}: the name {name} is reserved for the address; give the control another name")
            if names.setdefault((target, name), defn["id"]) != defn["id"]:
                raise BuildError(f"{rel}: the name {name} is already used by plate {names[(target, name)]} on that page")
        if target not in pages:
            pages[target] = target.read_bytes().decode("utf-8")
        block, summaries[stem] = plate_block(defn, claims, models)
        pages[target] = inject(pages[target], defn["id"], block)
        on_page.setdefault(target, []).append(stem)
        built += 1
    # A page with plates keeps their full receipts on its Sources page, sources/index.html beside it, which this fills between its markers in the page's plate order.
    files, served = claim_files(site), {}
    for target, stems in on_page.items():
        rel, shell = target.relative_to(site).as_posix(), target.parent / "sources" / "index.html"
        where = shell.relative_to(site).as_posix()
        if not shell.is_file():
            raise BuildError(f"{rel} has plates, so it needs a Sources page at {where}: copy site/ai/sources/index.html there and change its names and paths")
        if served.setdefault(shell, rel) != rel:
            raise BuildError(f"{rel} and {served[shell]} would share the Sources page {where}: give each page with plates its own folder")
        order = sorted(stems, key=lambda s: pages[target].index(f"<!-- plate:{s} -->"))
        census, toc, body, docs = sources_region(rel, [summaries[s] for s in order], claims, files, pages[target])
        text, named = shell.read_bytes().decode("utf-8"), f"{where}, the Sources page of {rel},"
        for name, block in (("sources:census", census), ("sources:toc", toc), ("sources:plates", body), ("sources:documents", docs)):
            text = region(text, name, block, named)
        pages[shell] = text
    extras = [site / only] if only else sorted(site.rglob("*.html"))
    for target in extras:
        text = pages.get(target) or target.read_bytes().decode("utf-8")
        if "data-pour=" not in text and "<!-- bench:" not in text and "data-answer=" not in text:
            continue
        rel = target.relative_to(site).as_posix()
        text = pour_answers(text, rel, lambda stem: summaries.get(stem) or (plate_block(definitions[stem], claims, models)[1] if stem in definitions else None))
        for match in list(BENCH.finditer(text)):
            stem = match["id"]
            if stem not in definitions:
                raise BuildError(f"{rel}: a bench row names plate {stem}, which has no definition")
            if stem not in summaries:
                summaries[stem] = plate_block(definitions[stem], claims, models)[1]
            start, end = f"<!-- bench:{stem} -->", f"<!-- /bench:{stem} -->"
            if text.count(start) != 1 or text.count(end) != 1:
                raise BuildError(f"{rel}: a bench row needs one {start} and one {end}")
            text = f'{text[:text.index(start) + len(start)]}\n{bench_html(summaries[stem], rel, definitions[stem]["page"])}\n{text[text.index(end):]}'
        pages[target] = pour_figures(text, rel, claims)
    written = []
    for target, text in pages.items():
        if target.read_bytes().decode("utf-8") != text:
            target.write_bytes(text.encode("utf-8"))
            written.append(target.relative_to(site).as_posix())
    return {"plates": built, "pages_written": written}


# Self-test ------------------------------------------------------------------------------------------

def sample_claim(claim_id, value=0.24, status="verified", **extra):
    return {"id": claim_id, "entity": "Example", "metric": "energy per use", "value": value, "low": None, "high": None, "unit": "Wh", "year": 2025,
            "boundary": "Counted: the data center. Not counted: the network.",
            "source": {"title": "Example \u2014 a report", "publisher": "Example Agency (authors)", "url": "https://example.org/files/users/report.pdf",
                       "published": "2025-08-21", "kind": "agency"},
            "quote": "The figure \u2014 as stated -- is <b>0.24</b> Wh", "derived": None, "status": status, "note": "Adversarial check: fine.", **extra}


def sample_plate(**extra):
    return {"schema": 1, "tier": "T0", "id": "sample", "page": "page.html", "eyebrow": "Energy per use", "title": "{label} used {display} in {year}",
            "plot": {"type": "ladder", "scale": "log"}, "default": "a",
            "rows": [{"id": "a", "label": "Row A", "claim": "s-1"}, {"id": "b", "label": "Row B", "claim": "s-2", "limit": "The B figure is an old estimate."},
                     {"id": "c", "label": "Row C", "claim": "s-3"}], **extra}


def sample_site(root, plate=None, claims=None):
    """A small site tree: one claims file, one plate, one page with markers. Returns its root."""
    root = Path(root)
    (root / "data" / "claims").mkdir(parents=True, exist_ok=True)
    (root / "data" / "plates").mkdir(parents=True, exist_ok=True)
    claims = claims or [sample_claim("s-1"), sample_claim("s-2", 12, "partly"), sample_claim("s-3", None)]
    (root / "data" / "claims" / "sample.json").write_text(json.dumps({"schema": 1, "tier": "T0", "cluster": "sample", "claims": claims}), encoding="utf-8")
    plate = plate or sample_plate()
    (root / "data" / "plates" / f"{plate['id']}.json").write_text(json.dumps(plate), encoding="utf-8")
    (root / "page.html").write_text(f"<main>before\n<!-- plate:{plate['id']} -->\nold\n<!-- /plate:{plate['id']} -->\nafter</main>", encoding="utf-8")
    sources_shell(root / "sources" / "index.html")
    return root


def sources_shell(path):
    """The least a Sources page holds: the markers this build fills. A real one copies site/ai/sources/index.html."""
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("<main><header>\n<!-- sources:census -->\n<!-- /sources:census -->\n</header><nav>\n<!-- sources:toc -->\n<!-- /sources:toc -->\n</nav>\n"
                    "<!-- sources:plates -->\n<!-- /sources:plates -->\n<!-- sources:documents -->\n<!-- /sources:documents -->\n</main>\n", encoding="utf-8", newline="\n")


def self_test():
    vp.self_test()
    assert number(0.24) == "0.24" and number(1234.5) == "1,234.5" and number(3600.0) == "3,600" and number(0.00001) == "0.00001"
    assert value_text(None, 2, 9) == "2 to 9" and value_text(5, 2, 9) == "5 (2 to 9)" and value_text(None, 20, None) == "at least 20" and value_text(None, None, None) is None
    assert value_text(None, 1200, None, open_word=OPEN_WORDS["over"]) == "over 1,200"
    assert us_date("2025-08-21") == "08/21/2025" and us_date("2021-06") == "06/2021"
    assert nice_domain([3, 87]) == [0, 100] and nice_ticks(0, 100) == [0, 20, 40, 60, 80, 100] and tick_text(20000, 40000) == "20K" and tick_text(0.25, 1) == "0.25"
    assert '</script' not in inline_json({"a": "</script> -- x"}) and json.loads(inline_json({"a": "</script> -- x"}))["a"] == "</script> -- x"
    with tempfile.TemporaryDirectory() as tmp:
        site = sample_site(Path(tmp) / "site")
        first = build(site)
        assert first == {"plates": 1, "pages_written": ["page.html", "sources/index.html"]}, first
        page = (site / "page.html").read_text(encoding="utf-8")
        sources = (site / "sources" / "index.html").read_text(encoding="utf-8")
        assert build(site)["pages_written"] == [], "a second run must change nothing"
        assert (site / "page.html").read_text(encoding="utf-8") == page
        assert "The B figure is an old estimate." in page and NO_MEASUREMENT in page and "Row A used 0.24 Wh in 2025" in page
        assert 'class="plate-sources"' not in page and 'href="sources/#sample"' in page and 'id="sample-source-s-2"' in sources and 'id="src-s-2"' in sources
        errors = []
        vp.check_text("page", page, errors)
        vp.check_text("sources", sources, errors)
        assert not errors and not vp.EM_DASH.search(page) and not vp.EM_DASH.search(sources), errors
        assert vp.check_plate_blocks("page", page, load_claims(site), errors) == 1 and not errors, errors
        evidence = Path(tmp) / "evidence"
        evidence.mkdir()
        cluster = {"cluster": "x", "claims": [sample_claim("x-1"), sample_claim("x-2", status="unverified")]}
        (evidence / "x.json").write_text(json.dumps(cluster), encoding="utf-8")
        (evidence / "x-jev.json").write_text("[]", encoding="utf-8")
        out = Path(tmp) / "out"
        assert export_claims(evidence, out) == {"x": 1}
        shipped = json.loads((out / "x.json").read_text(encoding="utf-8"))
        assert shipped["tier"] == "T0" and shipped["schema"] == 1 and "note" not in shipped["claims"][0] and "\u2014" in shipped["claims"][0]["quote"]
    return True


def main():
    parser = argparse.ArgumentParser(description="Build plates into pages, and export checked claims.")
    parser.add_argument("--self-test", action="store_true")
    parser.add_argument("--export-claims", nargs="*", metavar="CLUSTER", help="copy verified and partly claims for shipping")
    parser.add_argument("--evidence", default=EVIDENCE)
    parser.add_argument("--out", default=vp.SITE / "data" / "claims")
    parser.add_argument("--site", default=vp.SITE)
    parser.add_argument("--page", help="build only this page, as its path under site/ (ai/index.html)")
    args = parser.parse_args()
    try:
        if args.self_test:
            self_test()
            print(json.dumps({"self_test": "passed"}))
        elif args.export_claims is not None:
            print(json.dumps({"exported": export_claims(args.evidence, args.out, args.export_claims or None)}))
        else:
            print(json.dumps(build(args.site, args.page)))
    except BuildError as error:
        print(f"FAILED: {error}", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
