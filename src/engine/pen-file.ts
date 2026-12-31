import { validGesture, type Gesture } from './gesture.ts';

const format = 'hachurama-pen';
export const maxPenBytes = 8192;
export type PenFile = { format: typeof format; version: 1 | 2; gesture: Gesture; amount: number };

export function validAmount(amount: unknown): amount is number {
  return typeof amount === 'number' && Number.isInteger(amount) && amount >= 0 && amount <= 100;
}

// This file is a small set of numerical summaries. Any other field,
// including metadata or drawing coordinates, is outside the format.
export function encodePen(gesture: Gesture, amount = 100): string {
  if (!validGesture(gesture) || !validAmount(amount)) throw Error('Invalid pen measurements.');
  const content: PenFile = { format, version: gesture.contact ? 2 : 1, gesture, amount };
  return JSON.stringify(content, null, 2) + '\n';
}

export function decodePen(input: string): PenFile {
  if (input.length > maxPenBytes) throw Error('The pen file is too large.');
  const record = JSON.parse(input);
  if (
    !record ||
    Object.keys(record).length !== 4 ||
    record.format !== format ||
    record.version !== (record.gesture?.contact ? 2 : 1) ||
    !validGesture(record.gesture) ||
    !validAmount(record.amount)
  )
    throw Error('Invalid pen file.');
  return record;
}
