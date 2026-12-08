export interface Overview {
  current: { id: string; name: string; startsOn: string; endsOn: string; status: string };
  nextName: string;
  next: null | { id: string; name: string; startsOn: string; endsOn: string; feeRules: number; daysToStart: number; classes: { id: string; name: string; teacher: string | null }[] };
  classes: { id: string; name: string; students: number; placed: number; saved: boolean }[];
}
export interface Plan {
  cls: { id: string; name: string; top: boolean };
  next: { name: string; classes: { id: string; name: string }[] };
  sameClassId: string | null;
  suggestedId: string | null;
  saved: boolean;
  rows: { id: string; name: string; admissionNo: string; rollNo: number | null; duesPaise: number; to: string | null }[];
}
