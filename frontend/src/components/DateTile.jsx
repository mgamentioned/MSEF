import { dayNumber, fmtMonth, fmtWeekday } from "../lib/time";

export default function DateTile({ iso }) {
  return (
    <div className="date-tile">
      <span>{fmtWeekday(iso)}</span>
      <strong>{dayNumber(iso)}</strong>
      <span>{fmtMonth(iso)}</span>
    </div>
  );
}
