export type MapPoi = {
  id: string;
  label: string;
  x: number; // 0..1 across the map image
  y: number; // 0..1 down the map image
  href: string | null;
  kind: "intel" | "event" | "manual";
  hidden: boolean; // hidden by an admin on the map
  entryHidden: boolean; // the linked intel entry itself is hidden
  archived: boolean; // a mission that isn't one of the most recent
};
