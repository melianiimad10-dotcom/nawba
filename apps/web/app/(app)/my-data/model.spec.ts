import type { MyDataDocument, MyDataPayslip } from '@nawba/shared';
import { myDataCopy } from './copy';
import { eventsCsv, fileName, payslipsCsv, requestCopy, toCsv } from './model';

const t = myDataCopy.fr;

function copyOf(parts: object): MyDataDocument {
  return { generatedAt: '2026-12-24T10:00:00.000Z', parts } as unknown as MyDataDocument;
}

describe('toCsv', () => {
  it.each(['=1+1', '+1', '-1', '@SUM(A1)', ' =1', '\t=1', '\r=1'])(
    'neutralises %j',
    (text) => {
      expect(toCsv([[text]])).toBe(`\uFEFF"'${text}"`);
    },
  );

  it('keeps ordinary text, doubles quotes and leaves gaps empty', () => {
    expect(toCsv([['a "b"; c', 3, null]])).toBe('\uFEFF"a ""b""; c";3;""');
  });
});

describe('tables of the copy', () => {
  it('writes one line per punch with its entry', () => {
    const event = {
      occurredAt: '2026-12-01T08:00:00.000Z',
      type: 'check_in',
      source: 'manual',
      branch: '=HYPERLINK("x")',
      recordedBy: 'branch_manager',
      reason: null,
      proof: { entry: 7, receipt: { hash: 'abc' } },
    };
    const lines = eventsCsv(copyOf({ attendanceEvents: { items: [event] } }), t.events).split('\r\n');
    expect(lines).toHaveLength(2);
    expect(lines[1]).toBe(
      '"2026-12-01T08:00:00.000Z";"check_in";"manual";"\'=HYPERLINK(""x"")";"branch_manager";"";7;"abc"',
    );
  });

  it('writes one line per payslip version, in dinars, and none of a draft’s amounts', () => {
    const content = { gross: 6_000_000, cnas: 540_000, irg: 830_050, net: 4_629_950 };
    const paid = {
      month: '2026-10',
      reference: 'V-1',
      withheld: [],
      versions: [
        { version: 1, status: 'draft', recordedAt: 'a', content },
        { version: 2, status: 'paid', recordedAt: 'b', content },
      ],
    };
    const draft: Partial<MyDataPayslip> = {
      month: '2026-11',
      version: 1,
      status: 'draft',
      reference: null,
      versions: [],
      withheld: ['versions'],
    };
    const lines = payslipsCsv(copyOf({ payslips: { items: [paid, draft] } }), t.slips).split('\r\n');
    expect(lines.slice(1)).toEqual([
      '"2026-10";1;"draft";"a";"60000.00";"5400.00";"8300.50";"46299.50";"";""',
      '"2026-10";2;"paid";"b";"60000.00";"5400.00";"8300.50";"46299.50";"V-1";""',
      '"2026-11";1;"draft";"";"";"";"";"";"";"versions"',
    ]);
    const width = lines[0].split(';').length;
    expect(lines.every((line) => line.split(';').length === width)).toBe(true);
  });

  it('names the file by its date only', () => {
    expect(fileName(copyOf({}), 'my-data', 'json')).toBe('nawba-my-data-2026-12-24.json');
  });
});

describe('requestCopy', () => {
  const original = global.fetch;
  afterEach(() => {
    global.fetch = original;
  });

  it.each([
    [400, 'wrong'],
    [429, 'tooMany'],
    [403, 'failed'],
    [502, 'failed'],
  ])('turns status %i into %s', async (status, failure) => {
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status });
    expect(await requestCopy('x', 'fr')).toEqual({ failure });
  });

  it('sends the password in the body and never keeps the answer', async () => {
    const fetchMock = jest.fn().mockResolvedValue({ ok: true, json: async () => copyOf({}) });
    global.fetch = fetchMock;
    expect(await requestCopy('a b', 'ar')).toEqual({ copy: copyOf({}) });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/my-data');
    expect(init).toMatchObject({ method: 'POST', cache: 'no-store' });
    expect(JSON.parse(init.body)).toEqual({ password: 'a b', locale: 'ar' });
  });
});
