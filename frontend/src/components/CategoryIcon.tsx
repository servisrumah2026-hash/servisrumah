import { Flame, Package, Refrigerator, WashingMachine, Wind, Wrench } from "lucide-react";

const ICONS = { wind: Wind, refrigerator: Refrigerator, "washing-machine": WashingMachine, flame: Flame, package: Package };

export function CategoryIcon({ iconKey, className = "size-6" }: { iconKey: string; className?: string }) {
  const Icon = ICONS[iconKey as keyof typeof ICONS] ?? Wrench;
  return <Icon className={className} aria-hidden="true" />;
}
