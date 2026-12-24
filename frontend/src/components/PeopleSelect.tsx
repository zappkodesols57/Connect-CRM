import { MultiSelect, type Option } from "./MultiSelect";

/** Dropdown with tick boxes for choosing several people. */
export function PeopleSelect(props: { label: string; options: Option<number>[]; value: number[]; onChange: (ids: number[]) => void }) {
  return <MultiSelect {...props} placeholder="Select members…" empty="No active employees." />;
}
