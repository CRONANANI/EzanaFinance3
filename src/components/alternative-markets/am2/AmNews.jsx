'use client';

import { Table, TBody, TD, TH, THead, TR } from '@/components/ds';
import { Card, k } from '@/components/dashboard/kit';

/** Sample headlines. They were never published, so nothing here links to an article. */
export function AmNews({ items = [] }) {
  return (
    <Card title="News wire" tools={<span className={k.note}>Illustrative headlines</span>}>
      <Table variant="finance" className="am2-news">
        <caption className={k.srOnly}>Sample headlines, not published articles</caption>
        <THead>
          <TR>
            <TH scope="col">Sample time</TH>
            <TH scope="col">Topic</TH>
            <TH scope="col">Headline</TH>
            <TH scope="col" className={k.r}>
              Sample source
            </TH>
          </TR>
        </THead>
        <TBody>
          {items.map((n) => (
            <TR key={n.title}>
              <TD className="am2-muted">{n.time}</TD>
              <TD>
                <span className="am2-tag">{n.topic}</span>
              </TD>
              <TD className="am2-headline">{n.title}</TD>
              <TD className={`am2-muted ${k.r}`}>{n.source}</TD>
            </TR>
          ))}
        </TBody>
      </Table>
    </Card>
  );
}
