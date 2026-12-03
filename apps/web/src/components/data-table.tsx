import type { ReactNode } from 'react';
import { Card } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

interface Props<T> {
  rows: T[];
  rowKey: (row: T) => number;
  columns: { title: string; cell: (row: T) => ReactNode }[];
  /** Shown when there are no rows. */
  empty: string;
}

export function DataTable<T>({ rows, rowKey, columns, empty }: Props<T>) {
  if (rows.length === 0) return <p className="text-muted-foreground">{empty}</p>;
  return (
    <Card className="py-0">
      <Table>
        <TableHeader>
          <TableRow>
            {columns.map((column) => <TableHead key={column.title}>{column.title}</TableHead>)}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={rowKey(row)}>
              {columns.map((column) => <TableCell key={column.title}>{column.cell(row)}</TableCell>)}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  );
}
