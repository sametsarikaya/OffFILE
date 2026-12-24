import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import JSZip from 'jszip';
import { makePdf, makePng } from './fixtures';

/** One small real conversion per engine, so a broken engine file cannot ship unnoticed. */

const makeZip = () => new JSZip().file('note.txt', 'hi').generateAsync({ type: 'nodebuffer' });

/** One second of a 440 Hz tone. */
function makeWav(): Buffer {
  const rate = 44100;
  const wav = Buffer.alloc(44 + rate * 2);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + rate * 2, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(rate * 2, 40);
  for (let i = 0; i < rate; i++) {
    wav.writeInt16LE(Math.round(8000 * Math.sin((i * 2 * Math.PI * 440) / rate)), 44 + i * 2);
  }
  return wav;
}

/** A 10 mm square face, the smallest thing a STEP reader turns into triangles. */
function makeStep(): string {
  const corners = [
    [0, 0],
    [10, 0],
    [10, 10],
    [0, 10],
  ];
  const directions = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ];
  const lines = [
    "#1=APPLICATION_CONTEXT('automotive design');",
    "#2=PRODUCT_CONTEXT('',#1,'mechanical');",
    "#3=PRODUCT('face','face','',(#2));",
    "#4=PRODUCT_DEFINITION_FORMATION('','',#3);",
    "#5=PRODUCT_DEFINITION_CONTEXT('part definition',#1,'design');",
    "#6=PRODUCT_DEFINITION('design','',#4,#5);",
    "#7=PRODUCT_DEFINITION_SHAPE('','',#6);",
    '#8=(LENGTH_UNIT() NAMED_UNIT(*) SI_UNIT(.MILLI.,.METRE.));',
    '#9=(NAMED_UNIT(*) PLANE_ANGLE_UNIT() SI_UNIT($,.RADIAN.));',
    '#10=(NAMED_UNIT(*) SI_UNIT($,.STERADIAN.) SOLID_ANGLE_UNIT());',
    "#11=UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(1.E-07),#8,'','');",
    "#12=(GEOMETRIC_REPRESENTATION_CONTEXT(3) GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((#11)) GLOBAL_UNIT_ASSIGNED_CONTEXT((#8,#9,#10)) REPRESENTATION_CONTEXT('',''));",
    "#13=CARTESIAN_POINT('',(0.,0.,0.));",
    "#14=DIRECTION('',(0.,0.,1.));",
    "#15=DIRECTION('',(1.,0.,0.));",
    "#16=AXIS2_PLACEMENT_3D('',#13,#14,#15);",
    "#17=PLANE('',#16);",
    "#18=EDGE_LOOP('',(#60,#61,#62,#63));",
    "#19=FACE_OUTER_BOUND('',#18,.T.);",
    "#20=ADVANCED_FACE('',(#19),#17,.T.);",
    "#21=OPEN_SHELL('',(#20));",
    "#22=SHELL_BASED_SURFACE_MODEL('',(#21));",
    "#23=MANIFOLD_SURFACE_SHAPE_REPRESENTATION('',(#16,#22),#12);",
    '#24=SHAPE_DEFINITION_REPRESENTATION(#7,#23);',
  ];
  corners.forEach(([x, y], i) => {
    const [dx, dy] = directions[i];
    lines.push(
      `#${30 + i}=CARTESIAN_POINT('',(${x}.,${y}.,0.));`,
      `#${34 + i}=VERTEX_POINT('',#${30 + i});`,
      `#${40 + i}=DIRECTION('',(${dx}.,${dy}.,0.));`,
      `#${44 + i}=VECTOR('',#${40 + i},1.);`,
      `#${50 + i}=LINE('',#${30 + i},#${44 + i});`,
      `#${54 + i}=EDGE_CURVE('',#${34 + i},#${34 + ((i + 1) % 4)},#${50 + i},.T.);`,
      `#${60 + i}=ORIENTED_EDGE('',*,*,#${54 + i},.T.);`
    );
  });
  return [
    'ISO-10303-21;',
    'HEADER;',
    "FILE_DESCRIPTION((''),'2;1');",
    "FILE_NAME('face.step','2026-01-01T00:00:00',(''),(''),'','','');",
    "FILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));",
    'ENDSEC;',
    'DATA;',
    ...lines,
    'ENDSEC;',
    'END-ISO-10303-21;',
    '',
  ].join('\n');
}

const IFC = `ISO-10303-21;
HEADER;
FILE_DESCRIPTION(('ViewDefinition [ReferenceView]'),'2;1');
FILE_NAME('box.ifc','2026-01-01T00:00:00',(''),(''),'','','');
FILE_SCHEMA(('IFC4'));
ENDSEC;
DATA;
#1=IFCCARTESIANPOINT((0.,0.,0.));
#2=IFCAXIS2PLACEMENT3D(#1,$,$);
#3=IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-05,#2,$);
#4=IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.);
#5=IFCUNITASSIGNMENT((#4));
#6=IFCPROJECT('0YvctVUKr0kugbFTf53O9L',$,'P',$,$,$,$,(#3),#5);
#7=IFCLOCALPLACEMENT($,#2);
#8=IFCCARTESIANPOINT((0.,0.));
#9=IFCAXIS2PLACEMENT2D(#8,$);
#10=IFCRECTANGLEPROFILEDEF(.AREA.,$,#9,1.,1.);
#11=IFCDIRECTION((0.,0.,1.));
#12=IFCEXTRUDEDAREASOLID(#10,#2,#11,1.);
#13=IFCSHAPEREPRESENTATION(#3,'Body','SweptSolid',(#12));
#14=IFCPRODUCTDEFINITIONSHAPE($,$,(#13));
#15=IFCWALL('1YvctVUKr0kugbFTf53O9L',$,'W',$,$,#7,#14,$,$);
ENDSEC;
END-ISO-10303-21;
`;

const OBJ = 'v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n';
const CSV = 'name,age\nAda,36\nŞule,41\n';
const SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="red"/></svg>';
const POINT =
  '{"type":"FeatureCollection","features":[{"type":"Feature","properties":{"name":"A"},"geometry":{"type":"Point","coordinates":[29,41]}}]}';
const FONT = new URL('../src/assets/fonts/DejaVuSansMono-subset.ttf', import.meta.url);

interface Case {
  engine: string;
  name: string;
  data: () => Buffer | string | Promise<Buffer>;
  to: string;
  /** Bytes the result has to contain near its start. */
  expect: string;
  /** Convert to this first, for inputs that are tedious to build by hand. */
  via?: string;
}

const CASES: Case[] = [
  { engine: 'archive', name: 'a.zip', data: makeZip, to: 'tar', expect: 'note.txt' },
  { engine: 'av', name: 'a.wav', data: makeWav, to: 'flac', expect: 'fLaC' },
  { engine: 'cad', name: 'a.step', data: makeStep, to: 'glb', expect: 'glTF' },
  { engine: 'canvas', name: 'a.svg', data: () => SVG, to: 'png', expect: 'PNG' },
  { engine: 'data', name: 'a.csv', data: () => CSV, to: 'yaml', expect: 'Şule' },
  { engine: 'docs', name: 'a.md', data: () => '# Şule\n', to: 'docx', expect: 'PK' },
  { engine: 'ffmpeg', name: 'a.wav', data: makeWav, to: 'mp3', expect: 'ID3' },
  { engine: 'font', name: 'a.ttf', data: () => readFile(FONT), to: 'woff2', expect: 'wOF2' },
  { engine: 'geo', name: 'a.geojson', data: () => POINT, to: 'kml', expect: '<kml' },
  { engine: 'ifc', name: 'a.ifc', data: () => IFC, to: 'glb', expect: 'glTF' },
  { engine: 'magick', name: 'a.png', data: () => makePng(), to: 'psd', expect: '8BPS' },
  { engine: 'model', name: 'a.obj', data: () => OBJ, to: 'glb', expect: 'glTF' },
  {
    engine: 'office',
    name: 'a.md',
    data: () => '# Şule\n',
    via: 'pptx',
    to: 'txt',
    expect: 'Şule',
  },
  { engine: 'pdf', name: 'a.pdf', data: () => makePdf(1), to: 'png', expect: 'PNG' },
  {
    engine: 'pim',
    name: 'a.vcf',
    data: () => 'BEGIN:VCARD\r\nVERSION:3.0\r\nFN:Ada\r\nEND:VCARD\r\n',
    to: 'json',
    expect: 'Ada',
  },
  { engine: 'pixels', name: 'a.png', data: () => makePng(), to: 'bmp', expect: 'BM' },
  { engine: 'sheets', name: 'a.csv', data: () => CSV, to: 'xlsx', expect: 'PK' },
  {
    engine: 'subs',
    name: 'a.srt',
    data: () => '1\n00:00:01,000 --> 00:00:02,000\nHi\n',
    to: 'vtt',
    expect: 'WEBVTT',
  },
];

for (const c of CASES) {
  test(`${c.engine} engine converts ${c.name} to ${c.to}`, async ({ page }) => {
    test.setTimeout(60_000);
    await page.goto('/universal');
    const base64 = Buffer.from(await c.data()).toString('base64');

    const result = await page.evaluate(
      async ({ name, base64, via, to, engine }) => {
        const url = '/engines/core.js';
        const core = (await import(url)).default;
        let input = { name, bytes: Uint8Array.from(atob(base64), (ch) => ch.charCodeAt(0)) };

        for (const target of via ? [via, to] : [to]) {
          const { format } = core.detect(input.bytes, input.name);
          const last = target === to;
          const route = core
            .targetsFor(format)
            .find(
              (r: { to: string; steps: { engine: string }[] }) =>
                r.to === target && (!last || r.steps.some((s) => s.engine === engine))
            );
          if (!route) throw new Error(`no ${engine} route from ${format} to ${target}`);
          const { files } = await core.convert({ ...input, format }, route, {}, {});
          input = files[0];
        }
        return { text: new TextDecoder().decode(input.bytes.subarray(0, 4000)) };
      },
      { name: c.name, base64, via: c.via, to: c.to, engine: c.engine }
    );

    expect(result.text).toContain(c.expect);
  });
}

test('every engine file has a test above', async ({ page }) => {
  await page.goto('/');
  const source = await page.evaluate(async () => (await fetch('/engines/core.js')).text());
  const engines = new Set(
    [...source.matchAll(/id:"(\w+)",name:"[^"]+",license:/g)].map((m) => m[1])
  );
  expect([...engines].sort()).toEqual(CASES.map((c) => c.engine).sort());
});
