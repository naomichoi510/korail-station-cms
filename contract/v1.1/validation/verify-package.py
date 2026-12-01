#!/usr/bin/env python3
"""동봉된 TEST 패키지의 정적 감사 도구. 공통 validator/탐색 엔진이 아닙니다."""
import argparse
import copy
import datetime
from decimal import Decimal
import hashlib
import json
import math
from pathlib import Path
import re
import shutil
import struct
import subprocess
import tempfile
import xml.etree.ElementTree as ET
import zipfile
import zlib


ROOT = Path(__file__).resolve().parents[1]
QR_PATTERN = re.compile(r"^[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+$")


def require(condition, message):
    if not condition:
        raise ValueError(message)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def typed_checks(tsc, sample, fixtures):
    """기존 TypeScript를 임시 폴더에서 사용하며 저장소 설정을 변경하지 않습니다."""
    if tsc is None:
        return {"status": "not-run", "reason": "--tsc 미지정"}
    tsc = Path(tsc).resolve()
    require(tsc.is_file(), "TypeScript 실행 파일이 없습니다")
    with tempfile.TemporaryDirectory(prefix="cms-contract-typecheck-") as temp:
        target = Path(temp)
        for name in ("types.ts", "routing.types.ts", "fixture.types.ts"):
            shutil.copyfile(ROOT / name, target / name)
        program = '''
import type { Asset, DatasetEnvelope, DraftEnvelope } from './types';
import type { Validated, RoutePath, ValidationResult, AssetResolver, ValidateDataset, ValidatePublishedDataset } from './routing.types';
import type { RouteFixtureFile } from './fixture.types';
import type { Station, Category, NavigationEntry, Floor, StationNode, Destination, QrLocation, EdgeGuide, PhotoRef, NavigationTarget, PublishedEnvelope } from './types';
import type { IssueCode, ErrorCode, GuideStep } from './routing.types';
type ContentTarget = Extract<NavigationTarget, { kind: 'content' }>;
'''
        program += "const sample: DraftEnvelope = " + json.dumps(sample, ensure_ascii=False) + ";\n"
        program += "const fixtures: RouteFixtureFile = " + json.dumps(fixtures, ensure_ascii=False) + ";\n"
        program += '''
declare const validated: Validated<DatasetEnvelope>;
declare const raw: DraftEnvelope;
declare const validateDraft: ValidateDataset;
declare const validatePublished: ValidatePublishedDataset;
declare const asset: Asset;
// @ts-expect-error 검증 브랜드를 원본 초안에 직접 부여할 수 없음
const forged: Validated = raw;
// @ts-expect-error snapshot 최상위 수정 금지
validated.schemaVersion = '1.1';
// @ts-expect-error 중첩 객체 수정 금지
validated.data.station.name.ko = 'changed';
// @ts-expect-error 중첩 배열 수정 금지
validated.data.nodes.push(validated.data.nodes[0]);
// @ts-expect-error SVG를 안내 사진으로 선언할 수 없음
const wrongMime: Asset = { ...asset, kind: 'guidePhoto', mimeType: 'image/svg+xml', width: 1, height: 1 };
// @ts-expect-error 래스터 크기는 null일 수 없음
const noRasterSize: Asset = { ...asset, kind: 'guidePhoto', mimeType: 'image/png', width: null, height: null };
declare const route: RoutePath;
// @ts-expect-error 두 버전에 동시에 결합할 수 없음
const twoVersions: RoutePath = { ...route, publicationVersion: 'v1', draftRevision: 'r1' };
// @ts-expect-error 어느 버전에도 결합하지 않을 수 없음
const noVersion: RoutePath = { ...route, publicationVersion: null, draftRevision: null };
// @ts-expect-error 검증 실패의 issues 누락 금지
const noIssues: ValidationResult<DraftEnvelope> = { ok: false, error: { code: 'invalid-schema', message: 'invalid' } };
// @ts-expect-error 검증 실패 issues는 비어 있을 수 없음
const emptyIssues: ValidationResult<DraftEnvelope> = { ok: false, error: { code: 'invalid-schema', message: 'invalid', issues: [] } };
// @ts-expect-error resolver가 alt 원본이 될 수 없음
const resolverAlt: Awaited<ReturnType<AssetResolver>> = { ok: true, value: { url: 'assets/test.png', alt: { ko: 'x', en: 'x' } } };
const draftResult = validateDraft(sample, [], 'draft-import');
if (draftResult.ok) { const kind: 'draft' = draftResult.value.dataset.kind; }
const publishedResult = validatePublished({}, []);
if (publishedResult.ok) { const kind: 'published' = publishedResult.value.dataset.kind; }
'''
        boundary = json.loads((ROOT / "validation/contract-fixtures.json").read_text())
        program += "const fixtureIssueCodes: readonly IssueCode[] = " + json.dumps([c for values in boundary["issueCodes"].values() for c in values]) + ";\n"
        program += "const fixtureErrorCodes: readonly ErrorCode[] = " + json.dumps([c for row in boundary["errorPriority"] for c in row["codes"]]) + ";\n"
        for model, fields in boundary["publicTextFields"].items():
            for field, nullable in fields.items():
                key = field.removesuffix("[]")
                value_type = model + "['" + key + "']" + ("[number]" if field.endswith("[]") else "")
                variable = model + "_" + key
                program += "const field_" + variable + ": keyof " + model + " = '" + key + "';\n"
                program += "const nullable_" + variable + ": null extends " + value_type + " ? true : false = " + str(nullable).lower() + ";\n"
        program += '''
// @ts-expect-error 1.0 초안을 1.1로 소비할 수 없음
const legacyDraft: DraftEnvelope = { ...sample, schemaVersion: '1.0' };
// @ts-expect-error SVG 크기 한쪽만 null일 수 없음
const mixedSvg: Asset = { ...asset, kind: 'floorMap', mimeType: 'image/svg+xml', width: null, height: 1 };
// @ts-expect-error 닫힌 IssueCode 목록 외의 코드 금지
const unknownIssue: IssueCode = 'arbitrary-error';
// @ts-expect-error 미완성 사진 단계를 성공 GuideStep으로 반환 금지
const incompleteGuide: GuideStep['guide'] = { ...sample.data.edges[0].guide, photo: null };
// @ts-expect-error 임의 ErrorCode 금지
const unknownError: ErrorCode = 'partial-success';
// @ts-expect-error fixture도 schemaVersion 1.1 필수
const legacyFixture: RouteFixtureFile = { ...fixtures, schemaVersion: '1.0' };
declare const published: PublishedEnvelope;
// @ts-expect-error 1.0 공개본을 1.1로 소비할 수 없음
const legacyPublished: PublishedEnvelope = { ...published, schemaVersion: '1.0' };
declare const validatedPublished: Validated<PublishedEnvelope>;
// @ts-expect-error published 소비 검증 성공이 게시 미준비일 수 없음
const falsePublishedReady: ValidationResult<PublishedEnvelope> = { ok: true, value: { dataset: validatedPublished, report: { issues: [], structurallyValid: true, publicationReady: false } } };
const emptyDraft: DraftEnvelope = { ...sample, data: { ...sample.data, nodes: sample.data.nodes.map(n => ({ ...n, roles: [] })), navigationEntries: sample.data.navigationEntries.map(e => ({ ...e, target: { kind: 'destinations', destinationIds: [] } })) } };
'''
        (target / "check.ts").write_text(program)
        config = {"compilerOptions": {"strict": True, "noEmit": True, "target": "ES2022", "module": "ESNext", "moduleResolution": "Bundler", "lib": ["ES2022", "DOM"], "types": [], "skipLibCheck": False}, "files": ["check.ts", "types.ts", "routing.types.ts", "fixture.types.ts"]}
        (target / "tsconfig.json").write_text(json.dumps(config))
        result = subprocess.run(["node", str(tsc), "-p", str(target / "tsconfig.json")], capture_output=True, text=True)
        if result.returncode:
            # 임시 경로를 패키지 결과에 남기지 않습니다.
            raise ValueError("TypeScript 실패: " + result.stdout.replace(str(target), "<temporary>") + result.stderr.replace(str(target), "<temporary>"))
        version = subprocess.check_output(["node", str(tsc), "--version"], text=True).strip()
        return {"status": "passed", "version": version, "positiveCases": ["draft-sample", "fixture-file", "draft-result-kind", "published-result-kind", "empty-draft-lists", "public-text-field-nullability", "issue-error-catalog"], "negativeCases": program.count("@ts-expect-error")}


def png_structure(data):
    require(data[:8] == b"\x89PNG\r\n\x1a\n", "PNG 시그니처 불일치")
    offset = 8
    chunks = []
    pixels = b""
    dimensions = None
    while offset < len(data):
        size = struct.unpack(">I", data[offset:offset + 4])[0]
        kind = data[offset + 4:offset + 8]
        body = data[offset + 8:offset + 8 + size]
        crc = data[offset + 8 + size:offset + 12 + size]
        require(len(body) == size and len(crc) == 4, "PNG 청크 길이 불일치")
        require(zlib.crc32(kind + body) & 0xffffffff == struct.unpack(">I", crc)[0], "PNG CRC 불일치")
        if kind == b"IHDR":
            w, h, depth, color, compression, filtering, interlace = struct.unpack(">IIBBBBB", body)
            require(w > 0 and h > 0 and depth == 8 and color in (2, 6), "합성 PNG의 예상 외 형식")
            require((compression, filtering, interlace) == (0, 0, 0), "합성 PNG의 예상 외 압축 형식")
            dimensions = (w, h)
            channels = 3 if color == 2 else 4
        if kind == b"IDAT":
            pixels += body
        chunks.append(kind)
        offset += size + 12
        if kind == b"IEND":
            break
    require(dimensions is not None and chunks[0] == b"IHDR" and chunks[-1] == b"IEND" and offset == len(data), "PNG 구조 불일치")
    w, h = dimensions
    raw = zlib.decompress(pixels)
    require(len(raw) == h * (1 + w * channels), "PNG 스캔 행 길이 불일치")
    require(all(raw[i * (1 + w * channels)] <= 4 for i in range(h)), "PNG 필터 값 오류")
    return dimensions



DATE_PATTERN = re.compile(r"^(?!0000)[0-9]{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12][0-9]|3[01])T(?:[01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9](?:\.[0-9]{1,3})?(?:Z|[+-](?:[01][0-9]|2[0-3]):[0-5][0-9])$")


def id_ok(kind, value, station):
    """경계 fixture 참고 판정. 실제 공통 validator가 아닙니다."""
    if not isinstance(value, str):
        return False
    if kind == "station":
        return re.fullmatch(r"[A-Z][A-Z0-9]{0,15}", value) is not None
    if kind == "slug":
        return 1 <= len(value) <= 64 and re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", value) is not None
    if kind == "qr":
        return len(value) <= 64 and QR_PATTERN.fullmatch(value) is not None
    return kind in "FNEDA" and id_ok("station", station, station) and re.fullmatch(re.escape(station) + "-" + kind + r"[0-9]{1,12}", value) is not None


def date_ok(value, published):
    if not isinstance(value, str) or not DATE_PATTERN.fullmatch(value) or value.endswith("-00:00"):
        return False
    if published and not value.endswith("Z"):
        return False
    try:
        datetime.date.fromisoformat(value[:10])
    except ValueError:
        return False
    return True


def positive_number(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value) and value > 0


def svg_metadata(svg, dimensions):
    number = r"[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?"
    sep = r"(?:\s+|\s*,\s*)"
    match = re.fullmatch(r"\s*(" + number + ")" + sep + "(" + number + ")" + sep + "(" + number + ")" + sep + "(" + number + r")\s*", svg.attrib.get("viewBox", ""))
    require(match is not None, "SVG viewBox 형식")
    values = [float(v) for v in match.groups()]
    require(all(math.isfinite(v) for v in values) and values[2] > 0 and values[3] > 0, "SVG viewBox 범위")
    declared = [svg.attrib.get("width"), svg.attrib.get("height")]
    sizes = [dimensions["width"], dimensions["height"]]
    if declared == [None, None]:
        require(sizes == [None, None], "SVG 미선언 크기는 null 쌍이어야 함")
    else:
        require(all(v is not None for v in declared) and all(positive_number(v) for v in sizes), "SVG 크기 쌍")
        parsed = []
        for value in declared:
            require(re.fullmatch(number + r"(?:px)?", value.strip()) is not None, "SVG 절대 px 크기")
            parsed.append(float(value.strip().removesuffix("px")))
        require(all(positive_number(v) for v in parsed) and parsed == sizes, "SVG 원본/메타데이터 크기")
    return dict(zip(("minX", "minY", "width", "height"), values))


def boundary_checks(fixtures):
    """명세 참고값과 Python 대조 결과만 검사합니다. 공통 TS 함수 실행 아님."""
    require(fixtures["schemaVersion"] == "1.1" and fixtures["purpose"] == "contract-reference-only", "경계 fixture 버전/목적")
    counts = {}
    for row in fixtures["idCases"]:
        require(id_ok(row["kind"], row["value"], row["stationId"]) == row["valid"], "ID 경계 fixture 불일치")
    counts["idCases"] = len(fixtures["idCases"])
    for row in fixtures["referenceCases"]:
        actual = len(set(row["ids"])) == len(row["ids"]) and all(id_ok(row["kind"], v, row["stationId"]) for v in row["ids"]) and id_ok(row["kind"], row["reference"], row["stationId"]) and row["reference"] in row["ids"]
        require(actual == row["valid"], "역/종류/중복 참조 경계 불일치")
    counts["referenceCases"] = len(fixtures["referenceCases"])
    for row in fixtures["qrAliasCases"]:
        values = [v for record in row["rows"] for v in [record["id"], *record["legacyOriginIds"]]]
        actual = len(set(values)) == len(values) and all(id_ok("qr", v, "TEST") for v in values)
        require(actual == row["valid"], "QR 별칭 경계 불일치")
    counts["qrAliasCases"] = len(fixtures["qrAliasCases"])

    for row in fixtures["dateCases"]:
        require(date_ok(row["value"], row["publishedAt"]) == row["valid"], "날짜 경계 fixture 불일치")
    counts["dateCases"] = len(fixtures["dateCases"])
    for row in fixtures["publicTextCases"]:
        nullable = fixtures["publicTextFields"][row["model"]][row["field"]]
        value = row["value"]
        actual = nullable if value is None else isinstance(value, dict) and set(value) == {"ko", "en"} and all(isinstance(v, str) and bool(v.strip()) for v in value.values())
        require(actual == row["valid"], "공개 문구 fixture 불일치")
    counts["publicTextCases"] = len(fixtures["publicTextCases"])
    for row in fixtures["requiredPhotoCases"]:
        require((isinstance(row["value"], str) and bool(row["value"].strip())) == row["valid"], "촬영 요구 비어 있음 경계 불일치")
    counts["requiredPhotoCases"] = len(fixtures["requiredPhotoCases"])

    for row in fixtures["draftListCases"]:
        roles = row["roles"]
        structural = len(roles) == len(set(roles)) and set(roles) <= {"junction", "landmark", "qr", "destination", "connector"}
        require(structural == row["structurallyValid"], "빈 목록 구조 기대 불일치")
        if structural:
            ready = (not row["qrReferenced"] or "qr" in roles) and (not row["destinationReferenced"] or "destination" in roles)
            require(ready == row["rolesReady"], "공개 역할 기대 불일치")
            require((not row["destinationTarget"] or bool(row["destinationIds"])) == row["targetReady"], "공개 대상 목록 기대 불일치")
    counts["draftListCases"] = len(fixtures["draftListCases"])
    for row in fixtures["svgCases"]:
        try:
            actual_box = svg_metadata(ET.fromstring(row["svg"]), row["dimensions"])
            actual = row["floorViewBox"] is not None and row["floorViewBox"] == actual_box
        except (ValueError, ET.ParseError):
            actual = False
        require(actual == row["valid"], "SVG 경계 fixture 불일치")
    counts["svgCases"] = len(fixtures["svgCases"])
    orders = {row["stage"]: row["codes"] for row in fixtures["errorPriority"]}
    for row in fixtures["errorCases"]:
        selected = min(row["codes"], key=orders[row["stage"]].index)
        require(selected == row["expected"], "오류 우선순위 fixture 불일치")
    counts["errorPriorityCases"] = len(fixtures["errorCases"])
    all_codes = {code for codes in fixtures["issueCodes"].values() for code in codes}
    source = (ROOT / "routing.types.ts").read_text()
    declared_issues = set(re.findall(r"'([^']+)'", re.search(r"export type IssueCode\s*=(.*?);", source, re.S).group(1)))
    declared_errors = set(re.findall(r"'([^']+)'", re.search(r"export type ErrorCode\s*=(.*?);", source, re.S).group(1)))
    require(all_codes == declared_issues and set(fixtures["issueCodes"]) == declared_errors and {c for values in orders.values() for c in values} == declared_errors, "오류 목록 타입/fixture 불일치")
    def ordered_issues(rows):
        unique = {}
        for issue in rows:
            require(issue["code"] in all_codes, "Issue 목록 외 코드")
            require(all(ord(c) < 128 for c in issue["path"] + issue.get("recordId", "")), "Issue 경로/ID 비ASCII")
            require(re.fullmatch(r"(?:/(?:[^~/]|~[01])*)*", issue["path"]) is not None, "Issue JSON Pointer")
            key = (issue["code"], issue["path"], issue.get("recordId", ""))
            if key not in unique or issue["severity"] == "error":
                unique[key] = issue
        return [unique[key] for key in sorted(unique)]
    sort_case = fixtures["issueSortCase"]
    require(ordered_issues(sort_case["input"]) == sort_case["expected"] == ordered_issues(list(reversed(sort_case["input"]))), "Issue 안정 정렬 fixture 불일치")
    counts["issueSortCases"] = 2
    policy = {"required-photo-null": ("guide-incomplete", "guide.photo-missing"), "required-text-empty": ("guide-incomplete", "guide.text-missing"), "referenced-asset-missing": ("asset-unavailable", "asset.missing"), "referenced-revision-mismatch": ("asset-unavailable", "asset.revision"), "required-map-or-frame-missing": ("asset-unavailable", "asset.map")}
    for row in fixtures["guidePolicyCases"]:
        require(policy[row["condition"]] == (row["errorCode"], row["issueCode"]), "미완성 정책 기대값 불일치")
    counts["guidePolicyAgreement"] = len(fixtures["guidePolicyCases"])
    for row in fixtures["geometryPolicyCases"]:
        expected = None if all(v["map"] and v["frame"] for v in row["requiredFloors"]) else "asset-unavailable"
        require(row["expectedError"] == expected and row["otherFunctionsInvalidated"] is False, "Geometry 독립성 정책 기대값 불일치")
    counts["geometryPolicyAgreement"] = len(fixtures["geometryPolicyCases"])
    for row in fixtures["versionCases"]:
        require((row["value"] == "1.1") == row["valid"], "스키마 버전 거부 기대 불일치")
    counts["versionCases"] = len(fixtures["versionCases"])
    counts["issueCodes"] = len(all_codes)
    counts["errorCodes"] = len(declared_errors)
    return counts


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--tsc")
    parser.add_argument("--ac", help="보존 AC-1 디렉터리. 미지정 시 비교 생략")
    parser.add_argument("--rc", help="보존 원본 RC 디렉터리. 미지정 시 비교 검사 생략")
    args = parser.parse_args()
    for entry in ROOT.rglob("*"):
        if entry.is_file():
            require(entry.name != ".DS_Store" and not entry.name.startswith((".env", ".dev.vars")) and not any(part in ("node_modules", "dist", "__pycache__", "test-results", "playwright-report", ".git") for part in entry.relative_to(ROOT).parts) and entry.suffix not in (".pyc", ".tsbuildinfo", ".log"), "패키지에 불필요/비밀 파일이 포함됨")
    sample = json.loads((ROOT / "mockStation.json").read_text())
    fixtures = json.loads((ROOT / "route-fixtures.json").read_text())
    require(set(sample) == {"kind", "schemaVersion", "revision", "data"}, "초안 envelope 키 불일치")
    require(sample["kind"] == "draft" and sample["schemaVersion"] == "1.1", "초안 버전 불일치")
    boundary = json.loads((ROOT / "validation/contract-fixtures.json").read_text())
    contract_checks = boundary_checks(boundary)
    require(fixtures["schemaVersion"] == "1.1", "경로 fixture 버전 불일치")
    data = sample["data"]
    groups = ("categories", "navigationEntries", "floors", "nodes", "edges", "destinations", "qrLocations", "assets")
    require(set(data) == {"station", *groups}, "StationDatasetContent 키 불일치")
    require(data["station"]["id"] == "TEST", "TEST 아닌 데이터")
    index = {}
    for group in groups:
        require(isinstance(data[group], list), "목록 구조 불일치")
        index[group] = {x["id"]: x for x in data[group]}
        require(len(index[group]) == len(data[group]), "그룹 내부 ID 중복")
    require(id_ok("station", data["station"]["id"], "TEST"), "역 ID 문법")
    for group, kind in (("floors", "F"), ("nodes", "N"), ("edges", "E"), ("destinations", "D"), ("assets", "A"), ("categories", "slug"), ("navigationEntries", "slug")):
        require(all(id_ok(kind, row["id"], data["station"]["id"]) for row in data[group]), "ID 문법/역 접두 오류")
    aliases = []
    for q in data["qrLocations"]:
        aliases += [q["id"], *q["legacyOriginIds"]]
        require(q["nodeId"] in index["nodes"], "QR 노드 참조 불일치")
    require(all(len(q) <= 64 and QR_PATTERN.fullmatch(q) for q in aliases), "QR 문법 불일치")
    require(len(set(aliases)) == len(aliases) and QR_PATTERN.fullmatch("DJ-01"), "QR 별칭 중복/기존 문법 불일치")
    viewboxes = {}
    actual_files = {}
    png_count = svg_count = 0
    for asset in data["assets"]:
        relative = Path(asset["path"])
        require(not relative.is_absolute() and len(relative.parts) == 2 and relative.parts[0] == "assets" and "\\" not in asset["path"], "자산 상대경로 불일치")
        require(relative.stem == asset["id"], "자산 ID/경로 불일치")
        payload = (ROOT / relative).read_bytes()
        require(asset["contentHash"] == sha(payload) and asset["byteLength"] == len(payload), "해시/길이 불일치")
        require(asset["revision"] != asset["contentHash"], "샘플 검토 revision 미분리")
        actual_files[relative.as_posix()] = payload
        if asset["kind"] == "floorMap":
            require(asset["mimeType"] == "image/svg+xml" and relative.suffix == ".svg", "지도 MIME 불일치")
            require(b"<!DOCTYPE" not in payload.upper() and b"<!ENTITY" not in payload.upper(), "SVG 선언 거부")
            svg = ET.fromstring(payload)
            require(svg.tag == "{http://www.w3.org/2000/svg}svg", "SVG 루트 불일치")
            for element in svg.iter():
                require(element.tag.split("}")[-1] in ("svg", "rect", "path", "text"), "샘플 SVG의 예상 외 요소")
                require(all(not k.lower().split("}")[-1].startswith("on") and k.split("}")[-1] not in ("href", "src", "style") and "url(" not in v.lower() for k, v in element.attrib.items()), "SVG 외부/활성 속성")
            viewboxes[asset["id"]] = svg_metadata(svg, {"width": asset["width"], "height": asset["height"]})
            svg_count += 1
        else:
            # 동봉된 샘플은 PNG뿐입니다. JPEG/WebP 전체 디코더 검증으로 확대하지 않습니다.
            require(asset["mimeType"] == "image/png" and relative.suffix == ".png", "샘플 래스터 형식 불일치")
            require(png_structure(payload) == (asset["width"], asset["height"]), "PNG 크기 불일치")
            png_count += 1
    require(set(actual_files) == {p.relative_to(ROOT).as_posix() for p in (ROOT / "assets").iterdir() if p.is_file()}, "자산 누락/미등록 파일")
    for floor in data["floors"]:
        require(floor["mapAssetId"] in index["assets"] and floor["viewBox"] == viewboxes[floor["mapAssetId"]], "층/지도 참조 불일치")
    for node in data["nodes"]:
        box = index["floors"][node["floorId"]]["viewBox"]
        x, y = node["point"]["x"], node["point"]["y"]
        require(box["minX"] <= x <= box["minX"] + box["width"] and box["minY"] <= y <= box["minY"] + box["height"], "노드 좌표 범위")
    photo_refs = 0
    def photo(ref, kind):
        nonlocal photo_refs
        if ref is None:
            return
        asset = index["assets"][ref["assetId"]]
        require(asset["kind"] == kind and ref["assetRevision"] == asset["revision"], "PhotoRef 종류/revision 불일치")
        require(set(ref["alt"]) == {"ko", "en"} and all(isinstance(t, str) and t.strip() for t in ref["alt"].values()), "샘플 alt 불일치")
        photo_refs += 1
    for dest in data["destinations"]:
        require(dest["nodeId"] in index["nodes"], "목적지 참조 불일치")
        photo(dest["arrivalPhoto"], "arrivalPhoto")
    for qr in data["qrLocations"]:
        photo(qr["photo"], "originPhoto")
    for entry in data["navigationEntries"]:
        require(entry["legacyMobileDestinationId"] is None or id_ok("slug", entry["legacyMobileDestinationId"], "TEST"), "기존 모바일 목적지 slug 오류")
        require(entry["categoryId"] in index["categories"], "메뉴 카테고리 참조 불일치")
        if entry["target"]["kind"] == "destinations":
            require(all(d in index["destinations"] for d in entry["target"]["destinationIds"]), "메뉴 목적지 참조 불일치")
    for edge in data["edges"]:
        a, b = index["nodes"][edge["fromNodeId"]], index["nodes"][edge["toNodeId"]]
        require(a["id"] != b["id"], "자체 루프")
        if a["floorId"] == b["floorId"]:
            require(len(edge["geometry"]) >= 2 and edge["geometry"][0] == a["point"] and edge["geometry"][-1] == b["point"], "구간 끝점 불일치")
        else:
            require(edge["geometry"] == [] and edge["kind"] in ("stairs", "escalator", "elevator", "ramp"), "층간 구간 불일치")
        if edge["reverseEdgeId"] is not None:
            rev = index["edges"][edge["reverseEdgeId"]]
            require(rev["fromNodeId"] == b["id"] and rev["toNodeId"] == a["id"] and rev["reverseEdgeId"] == edge["id"], "역방향 참조 불일치")
        for measured in (edge["distanceMeters"], edge["estimatedSeconds"]):
            if measured is not None:
                require(Decimal(str(measured["value"])) > 0, "비용 양수 조건")
        distance = edge["distanceMeters"]
        if distance is not None:
            units = Decimal(str(distance["value"])) * 1000
            require(units == units.to_integral_value() and units <= 2**53 - 1, "거리 정밀도/상한")
        guide = edge["guide"]
        photo(guide["photo"], "guidePhoto")
        photo(guide["stepMap"], "stepMap")
        if guide["arrow"] is not None:
            arrow = guide["arrow"]
            require(guide["photo"] is not None and arrow["photoRevision"] == guide["photo"]["assetRevision"], "화살표 revision 불일치")
            require(0 <= arrow["x"] <= 1 and 0 <= arrow["y"] <= 1 and 0 <= arrow["rotation"] < 360, "화살표 범위 불일치")
    reviewables = []
    def walk(value):
        if isinstance(value, dict):
            if {"revision", "verification", "developmentOnly"} <= value.keys():
                reviewables.append(value)
            for nested in value.values():
                walk(nested)
        elif isinstance(value, list):
            for nested in value:
                walk(nested)
    walk(data)
    require(all(v["developmentOnly"] is True and v["verification"] == {"status": "unverified", "evidence": None} for v in reviewables), "샘플 승인 상태 변경")
    require(all(a["source"] == "synthetic" and a["usageApproval"] == {"status": "pending", "evidenceRef": None} for a in data["assets"]), "합성/미승인 상태 변경")
    require(fixtures["expectationFormat"] == "result-projection-v1" and len(fixtures["cases"]) == 8, "fixture 형식 불일치")
    require(len({c["id"] for c in fixtures["cases"]}) == 8, "fixture ID 중복")
    specified_paths = 0
    for case in fixtures["cases"]:
        candidate = copy.deepcopy(index)
        patch = case.get("patch")
        if patch:
            if "edgeId" in patch:
                require(patch["edgeId"] in candidate["edges"], "fixture patch 참조")
                candidate["edges"][patch["edgeId"]].update({k: v for k, v in patch.items() if k != "edgeId"})
            else:
                require(patch["qrId"] in candidate["qrLocations"], "fixture QR patch 참조")
        expected, query = case["expected"], case["query"]
        require(query["stationId"] == "TEST" and query["destinationId"] in candidate["destinations"], "fixture query 참조")
        if expected["ok"]:
            require(set(expected) == {"ok", "edgeIds", "cost"}, "성공 projection 구조")
            cursor = candidate["qrLocations"][query["origin"]["qrId"]]["nodeId"]
            units = Decimal(0)
            for edge_id in expected["edgeIds"]:
                edge = candidate["edges"][edge_id]
                require(edge["fromNodeId"] == cursor and edge["status"] == "open", "지정 경로 연결 불일치")
                if query["profile"] == "avoidStairs":
                    require(edge["kind"] != "stairs", "계단 회피 지정 경로 불일치")
                if query["profile"] == "stepFree":
                    require(edge["kind"] not in ("stairs", "escalator") and edge["stepFree"] is True, "stepFree 지정 경로 불일치")
                cursor = edge["toNodeId"]
                units += Decimal(str(edge["distanceMeters"]["value"])) * 1000
            require(cursor == candidate["destinations"][query["destinationId"]]["nodeId"], "지정 경로 도착 노드 불일치")
            require(units / 1000 == Decimal(str(expected["cost"]["value"])) and expected["cost"]["unit"] == "m", "지정 경로 비용 불일치")
            specified_paths += 1
        else:
            require(set(expected) == {"ok", "code"}, "실패 projection 구조")
    with tempfile.TemporaryDirectory(prefix="cms-sample-unzip-") as temp:
        with zipfile.ZipFile(ROOT / "mock-station.zip") as archive:
            expected_files = {"station.json": (ROOT / "mockStation.json").read_bytes(), **actual_files}
            require(len(archive.namelist()) == len(expected_files) and set(archive.namelist()) == set(expected_files), "샘플 ZIP 엔트리 불일치")
            require(archive.testzip() is None, "ZIP CRC 불일치")
            # 위에서 고정된 경로 집합과 일치함을 확인한 합성 ZIP만 해제합니다.
            archive.extractall(temp)
            for name, payload in expected_files.items():
                require((Path(temp) / name).read_bytes() == payload, "ZIP 해제 바이트 불일치")
    normative = {name: (ROOT / name).read_text() for name in ("P0_DECISIONS.md", "DATA_SCHEMA.md", "ROUTING_RULES.md", "README.md", "CMS_DEVELOPMENT_GUIDE.md", "AGENTS.md")}
    require(all(f"D0{i}" in normative["P0_DECISIONS.md"] for i in range(1, 8)), "결정 기록 누락")
    require(all(f"OPEN-0{i} — 해소" in normative["P0_DECISIONS.md"] for i in range(1, 7)), "P0 해소 기록 누락")
    require("P0 미결 0개" in normative["P0_DECISIONS.md"], "기술 승인 상태 불일치")
    for i, row in enumerate(boundary["errorPriority"], 1):
        require("| " + str(i) + " " + row["stage"] + " | " + " → ".join(row["codes"]) + " |" in normative["ROUTING_RULES.md"], "오류 우선순위 문서/fixture 불일치")
    for code, issues in boundary["issueCodes"].items():
        require("| " + code + " | " + ", ".join("`" + v + "`" for v in issues) + " |" in normative["ROUTING_RULES.md"], "Issue 문서/fixture 불일치")
    require("`" + DATE_PATTERN.pattern + "`" in normative["DATA_SCHEMA.md"], "날짜 정규식 문서/도구 불일치")
    require("0.001m" in normative["DATA_SCHEMA.md"] and "ASCII" in normative["ROUTING_RULES.md"] and "result-projection-v1" in normative["ROUTING_RULES.md"], "문서 결정 표식 누락")
    rc_diff = {"status": "not-run"}
    if args.rc:
        rc = Path(args.rc)
        rc_files = {p.relative_to(rc).as_posix(): p.read_bytes() for p in rc.rglob("*") if p.is_file() and p.name != ".DS_Store"}
        current = {p.relative_to(ROOT).as_posix(): p.read_bytes() for p in ROOT.rglob("*") if p.is_file()}
        require(set(rc_files) <= set(current), "RC 필수 파일 누락")
        require(json.loads((rc / "route-fixtures.json").read_text())["cases"] == fixtures["cases"], "RC 경로 fixture 의미 변경")
        require(all(current[k] == v for k, v in rc_files.items() if k.startswith("assets/")), "합성 자산 원본 변경")
        rc_diff = {"status": "passed", "changed": sorted(k for k, v in rc_files.items() if current[k] != v), "added": sorted(set(current) - set(rc_files)), "missing": []}
    ac_diff = {"status": "not-run"}
    if args.ac:
        ac = Path(args.ac)
        source_files = {x.relative_to(ac).as_posix(): x.read_bytes() for x in ac.rglob("*") if x.is_file() and x.name != ".DS_Store"}
        current = {x.relative_to(ROOT).as_posix(): x.read_bytes() for x in ROOT.rglob("*") if x.is_file()}
        require(set(source_files) <= set(current), "AC-1 파일 누락")
        require(json.loads((ac / "route-fixtures.json").read_text())["cases"] == fixtures["cases"], "AC-1 경로 fixture 의미 변경")
        require(all(current[k] == v for k, v in source_files.items() if k.startswith("assets/")), "AC-1 자산 변경")
        ac_diff = {"status": "passed", "changed": sorted(k for k, v in source_files.items() if current[k] != v), "added": sorted(set(current) - set(source_files)), "missing": []}
    result = {"status": "static-checks-passed", "typecheck": typed_checks(args.tsc, sample, fixtures), "assets": {"svg": svg_count, "png": png_count, "photoRefs": photo_refs}, "reviewablesUnverified": len(reviewables), "fixtureShapes": 8, "specifiedPathsOnly": specified_paths, "sampleZipEntries": len(expected_files), "rcDiff": rc_diff, "engineTests": "not-run-no-engine", "contractReferenceChecks": contract_checks, "acDiff": ac_diff, "schemaVersion": "1.1", "openP0": [], "technicalApproval": "approved", "operationalApproval": "not-approved"}
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
