export interface ExcelColumn<T> {
  readonly header: string;
  readonly value: (row: T, index: number) => string | number | null | undefined;
  readonly type?: 'String' | 'Number';
}

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function downloadExcelSpreadsheet<T>(options: {
  readonly fileName: string;
  readonly sheetName: string;
  readonly title: string;
  readonly subtitle?: string;
  readonly columns: readonly ExcelColumn<T>[];
  readonly rows: readonly T[];
  readonly summaryRow?: readonly {
    readonly colIndex: number;
    readonly value: string | number;
    readonly type?: 'String' | 'Number';
  }[];
}): void {
  const { fileName, sheetName, title, subtitle, columns, rows, summaryRow } = options;

  const headerCells = columns
    .map(
      (col) =>
        `<Cell ss:StyleID="sHeader"><Data ss:Type="String">${escapeXml(col.header)}</Data></Cell>`,
    )
    .join('');

  const dataRowsXml = rows
    .map((row, rowIdx) => {
      const cells = columns
        .map((col) => {
          const rawVal = col.value(row, rowIdx);
          if (rawVal === null || rawVal === undefined || rawVal === '') {
            return `<Cell ss:StyleID="sCell"><Data ss:Type="String">-</Data></Cell>`;
          }
          if (col.type === 'Number' && typeof rawVal === 'number' && Number.isFinite(rawVal)) {
            return `<Cell ss:StyleID="sNumber"><Data ss:Type="Number">${rawVal}</Data></Cell>`;
          }
          return `<Cell ss:StyleID="sCell"><Data ss:Type="String">${escapeXml(String(rawVal))}</Data></Cell>`;
        })
        .join('');
      return `<Row ss:Height="20">${cells}</Row>`;
    })
    .join('\n');

  let summaryXml = '';
  if (summaryRow && summaryRow.length > 0) {
    const summaryCells = columns
      .map((_, idx) => {
        const found = summaryRow.find((s) => s.colIndex === idx);
        if (!found) {
          return `<Cell ss:StyleID="sTotal"><Data ss:Type="String"></Data></Cell>`;
        }
        if (found.type === 'Number' && typeof found.value === 'number') {
          return `<Cell ss:StyleID="sTotalNumber"><Data ss:Type="Number">${found.value}</Data></Cell>`;
        }
        return `<Cell ss:StyleID="sTotal"><Data ss:Type="String">${escapeXml(String(found.value))}</Data></Cell>`;
      })
      .join('');
    summaryXml = `<Row ss:Height="22">${summaryCells}</Row>`;
  }

  const colWidthsXml = columns
    .map((col) => {
      const width = Math.max(col.header.length * 8 + 24, 95);
      return `<Column ss:AutoFitWidth="1" ss:Width="${width}"/>`;
    })
    .join('');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="Default" ss:Name="Normal">
   <Alignment ss:Vertical="Center"/>
   <Font ss:FontName="Calibri" ss:Size="10" ss:Color="#1E293B"/>
  </Style>
  <Style ss:ID="sTitle">
   <Font ss:FontName="Calibri" ss:Size="13" ss:Bold="1" ss:Color="#0F172A"/>
  </Style>
  <Style ss:ID="sSubtitle">
   <Font ss:FontName="Calibri" ss:Size="9" ss:Italic="1" ss:Color="#64748B"/>
  </Style>
  <Style ss:ID="sHeader">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/>
   </Borders>
   <Font ss:FontName="Calibri" ss:Size="10" ss:Bold="1" ss:Color="#FFFFFF"/>
   <Interior ss:Color="#1E3A8A" ss:Pattern="Solid"/>
  </Style>
  <Style ss:ID="sCell">
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
   </Borders>
  </Style>
  <Style ss:ID="sNumber">
   <Alignment ss:Horizontal="Right" ss:Vertical="Center"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
   </Borders>
   <NumberFormat ss:Format="#,##0"/>
  </Style>
  <Style ss:ID="sTotal">
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Double" ss:Weight="2" ss:Color="#94A3B8"/>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#94A3B8"/>
   </Borders>
   <Font ss:FontName="Calibri" ss:Size="10" ss:Bold="1" ss:Color="#0F172A"/>
   <Interior ss:Color="#F1F5F9" ss:Pattern="Solid"/>
  </Style>
  <Style ss:ID="sTotalNumber">
   <Alignment ss:Horizontal="Right" ss:Vertical="Center"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Double" ss:Weight="2" ss:Color="#94A3B8"/>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#94A3B8"/>
   </Borders>
   <Font ss:FontName="Calibri" ss:Size="10" ss:Bold="1" ss:Color="#065F46"/>
   <Interior ss:Color="#ECFDF5" ss:Pattern="Solid"/>
   <NumberFormat ss:Format="#,##0"/>
  </Style>
 </Styles>
 <Worksheet ss:Name="${escapeXml(sheetName.slice(0, 31))}">
  <Table>
   ${colWidthsXml}
   <Row ss:Height="24">
    <Cell ss:StyleID="sTitle"><Data ss:Type="String">${escapeXml(title)}</Data></Cell>
   </Row>
   ${
     subtitle
       ? `<Row ss:Height="18"><Cell ss:StyleID="sSubtitle"><Data ss:Type="String">${escapeXml(subtitle)}</Data></Cell></Row>`
       : ''
   }
   <Row ss:Height="10"/>
   <Row ss:Height="24">${headerCells}</Row>
   ${dataRowsXml}
   ${summaryXml}
  </Table>
 </Worksheet>
</Workbook>`;

  const browser = globalThis as unknown as {
    Blob: new (parts: readonly string[], options?: { readonly type: string }) => unknown;
    URL: {
      createObjectURL(blob: unknown): string;
      revokeObjectURL(url: string): void;
    };
    document: {
      createElement(tagName: 'a'): { href: string; download: string; click(): void };
      body: { appendChild(node: unknown): void; removeChild(node: unknown): void };
    };
  };

  const blob = new browser.Blob(['\uFEFF' + xml], {
    type: 'application/vnd.ms-excel;charset=utf-8;',
  });
  const url = browser.URL.createObjectURL(blob);
  const link = browser.document.createElement('a');
  link.href = url;
  link.download = fileName;
  browser.document.body.appendChild(link);
  link.click();
  browser.document.body.removeChild(link);
  browser.URL.revokeObjectURL(url);
}