export type PlotMode = "neutron" | "carrier" | "standard";
export type ProfileKind = "ship" | "carrier";
export type ViewId = "plot" | "nav" | "ships" | "saved";

export type PlaceKind = "system" | "station";

export interface Place {
  kind: PlaceKind;
  name: string;
  system: string;
  marketId?: number;
  stationType?: string;
  distanceLs?: number;
}

export interface StationDetails {
  name: string;
  system: string;
  type: string;
  distanceLs: number | null;
  pad: "L" | "M" | "S" | "?";
  largePads: number;
  mediumPads: number;
  smallPads: number;
  isPlanetary: boolean;
  services: string[];
  marketId?: number;
}

export interface ShipProfile {
  id: string;
  name: string;
  kind: ProfileKind;
  jumpRange: number;
  fuelTank: number;
  maxFuelPerJump: number;
  cargo: number;
  supercharge: 4 | 6;
  fuelPower: number;
  fuelMultiplier: number;
  optimalMass: number;
  baseMass: number;
  internalTank: number;
  rangeBoost: number;
  carrierCapacity: number;
  capacityUsed: number;
  tritiumTank: number;
  tritiumMarket: number;
}

export interface RouteJump {
  index: number;
  system: string;
  id64?: string;
  distanceLy: number;
  remainingLy: number;
  neutron: boolean;
  scoopable: boolean;
  mustRefuel: boolean;
  tritiumUsed?: number;
  tritiumInTank?: number;
  tritiumInMarket?: number;
  hasIcyRing?: boolean;
  mustRestock?: boolean;
  restockAmount?: number;
  waypoint?: boolean;
  jumpsInLeg?: number;
}

export interface PlottedRoute {
  id: string;
  mode: PlotMode;
  createdAt: number;
  from: Place;
  to: Place;
  waypoints: Place[];
  profileName: string;
  totalDistanceLy: number;
  totalJumps: number;
  totalTritium?: number;
  jumps: RouteJump[];
  destinationStation?: StationDetails | null;
  currentIndex: number;
  summary: string;
}

export interface JobStart {
  job: string;
  status: string;
}

export interface JobPoll {
  job: string;
  status: string;
  state?: string;
  error?: string;
  route?: Omit<PlottedRoute, "id" | "createdAt" | "currentIndex" | "from" | "to" | "waypoints" | "profileName" | "destinationStation"> & {
    destinationStation?: StationDetails | null;
  };
}
