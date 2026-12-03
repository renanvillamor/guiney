/** Starts a part of the recipe, such as "For the sauce". What follows belongs to it. */
export interface Heading {
  key: number;
  heading: string;
}
export type Row<T> = T | Heading;
export const isHeading = <T extends object>(row: Row<T>): row is Heading => 'heading' in row;

/** Rows with a heading wherever the part changes. */
export function withHeadings<T>(items: T[], sectionOf: (item: T) => string, keyOf: (index: number) => number): Row<T>[] {
  const rows: Row<T>[] = [];
  let current = '';
  items.forEach((item, index) => {
    const section = sectionOf(item);
    if (section !== current && section !== '') rows.push({ key: keyOf(index) + 100_000, heading: section });
    current = section;
    rows.push(item);
  });
  return rows;
}

/** Each item with the part it is in. A heading left empty ends the part. */
export function sectioned<T extends object>(rows: Row<T>[]): (T & { section: string })[] {
  let section = '';
  return rows.flatMap((row) => {
    if (isHeading(row)) {
      section = row.heading.trim();
      return [];
    }
    return [{ ...(row as T), section }];
  });
}
