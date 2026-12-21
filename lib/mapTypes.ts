export type MapMission = {
  id: string;
  title: string;
  href: string;
  older: boolean; // not one of the most recent missions (only shown to admins, or when asked for)
};

export type MapPoi = {
  id: string;
  label: string;
  x: number; // 0..1 across the map image
  y: number; // 0..1 down the map image
  href: string | null; // the intel page this point or label opens, if any
  linkIntelId: string | null; // for custom points and region labels: the intel entry they link to
  kind: "intel" | "manual" | "region"; // region = a text-only area label, no dot
  size: "s" | "m" | "l"; // text size for region labels
  regionId: string | null; // the region label this point is tagged with
  importance: "low" | "medium" | "high"; // makes the dot and its label smaller/dimmer (never shown as text)
  hidden: boolean; // hidden by an admin on the map
  entryHidden: boolean; // the linked intel entry itself is hidden
  missions: MapMission[]; // missions that take place at this point
};
