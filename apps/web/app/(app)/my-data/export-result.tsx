import { MY_DATA_PARTS, type MyDataDocument } from '@nawba/shared';
import { Button } from '@/components/ui/button';
import { Panel, PanelBody, PanelHeader } from '@/components/ui/panel';
import { Table, TableWrap } from '@/components/ui/table';
import { interpolate } from '@/lib/i18n/interpolate';
import type { MyDataCopy } from './copy';
import { eventsCsv, fileName, payslipsCsv, saveFile } from './model';

/** Rows per part, and the tables made from the copy in the browser. */
export function ExportResult({
  copy,
  onSaveJson,
  t,
}: {
  copy: MyDataDocument;
  onSaveJson: () => void;
  t: MyDataCopy;
}) {
  const { attendanceEvents, payslips } = copy.parts;
  const saveCsv = (part: string, content: string) =>
    saveFile(fileName(copy, part, 'csv'), content, 'text/csv');
  return (
    <Panel>
      <PanelHeader
        title={t.resultTitle}
        actions={
          <Button size="sm" onClick={onSaveJson}>
            {t.again}
          </Button>
        }
      />
      <TableWrap>
        <Table>
          <thead>
            <tr>
              <th scope="col">{t.part}</th>
              <th scope="col">{t.rows}</th>
            </tr>
          </thead>
          <tbody>
            {MY_DATA_PARTS.map((name) => {
              const { title, total, included, complete } = copy.parts[name];
              return (
                <tr key={name}>
                  <td>{title}</td>
                  <td>{complete ? included : interpolate(t.cut, { included, total })}</td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      </TableWrap>
      <PanelBody>
        <h3 className="my-data-subtitle">{t.tables}</h3>
        <p className="muted">{t.tablesHint}</p>
        <div className="my-data-actions">
          <Button
            disabled={attendanceEvents.included === 0}
            onClick={() => saveCsv('attendance', eventsCsv(copy, t.events))}
          >
            {t.eventsCsv}
          </Button>
          <Button
            disabled={payslips.included === 0}
            onClick={() => saveCsv('payslips', payslipsCsv(copy, t.slips))}
          >
            {t.payslipsCsv}
          </Button>
        </div>
      </PanelBody>
    </Panel>
  );
}
