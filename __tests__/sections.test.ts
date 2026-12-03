import { isHeading, sectioned, withHeadings } from '@/lib/sections';

describe('sections in the editor', () => {
  const steps = [
    { key: 1, text: 'Mix.', section: 'Marinade' },
    { key: 2, text: 'Rest.', section: 'Marinade' },
    { key: 3, text: 'Fry.', section: 'Sauce' },
    { key: 4, text: 'Serve.', section: '' },
  ];

  it('puts a heading where each part starts', () => {
    const rows = withHeadings(steps, (step) => step.section, (key) => key);
    expect(rows.map((row) => (isHeading(row) ? `# ${row.heading}` : row.text))).toEqual([
      '# Marinade', 'Mix.', 'Rest.', '# Sauce', 'Fry.', 'Serve.',
    ]);
    expect(new Set(rows.map((row) => row.key)).size).toBe(rows.length);
  });

  it('gives each item the heading above it, and round-trips', () => {
    const rows = withHeadings(steps, (step) => step.section, (key) => key);
    expect(sectioned(rows).map((step) => step.section)).toEqual(['Marinade', 'Marinade', 'Sauce', 'Sauce']);
  });

  it('moves items to the part above when a heading is removed, and ends a part on an empty one', () => {
    const rows = withHeadings(steps, (step) => step.section, (key) => key).filter(
      (row) => !(isHeading(row) && row.heading === 'Sauce'),
    );
    expect(sectioned(rows).map((step) => step.section)).toEqual(['Marinade', 'Marinade', 'Marinade', 'Marinade']);
    expect(sectioned([{ key: 9, heading: '  ' }, steps[0]!]).map((step) => step.section)).toEqual(['']);
  });
});
