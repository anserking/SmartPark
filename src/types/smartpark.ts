export type Coordinate = {
  latitude: number;
  longitude: number;
};

export type VehicleType = 'car' | 'bike';

export type Destination = {
  id: string;
  name: string;
  category: string | null;
  address: string | null;
  location: Coordinate;
  /** Google place ID. Safe to keep; names and addresses are not stored. */
  placeId?: string | null;
};

export type AvailabilityStatus =
  | 'verified'
  | 'unverified'
  | 'unavailable'
  | 'unknown';

export type ParkingFacility = {
  id: string;
  name: string | null;
  address: string | null;
  location: Coordinate;
  parkingType: string | null;
  hourlyFee: number | null;
  supportsCar: boolean | null;
  supportsBike: boolean | null;
  availabilityStatus: AvailabilityStatus;
  verificationStatus: 'verified' | 'unverified';
};

export type MapParkingFacility = {
  id: string;
  name: string | null;
  address: string | null;
  location: Coordinate;
  parkingType: string;
  fee: string | null;
  capacity: number | null;
  supportsCar: boolean | null;
  supportsBike: boolean | null;
  straightLineDistanceMeters: number;
  availabilityStatus: AvailabilityStatus;
  verificationStatus: 'verified' | 'unverified';
  source: string;
};

export type PhotoAuthor = { name: string; uri: string | null };

export type PlacePhoto = {
  /** Places photo reference, resolved through the API proxy. */
  name: string;
  width: number | null;
  height: number | null;
  authors: PhotoAuthor[];
};

export type OpeningHours = {
  openNow: boolean | null;
  /** One line per day, Monday first, as Google describes them. */
  weekdayDescriptions: string[];
};

export type ParkingRecommendation = Omit<
  MapParkingFacility,
  'straightLineDistanceMeters'
> & {
  hourlyFee: number | null;
  destinationDistanceMeters: number;
  destinationDistanceMethod: 'road' | 'straight_line';
  userDistanceMeters: number | null;
  rating: number | null;
  ratingCount: number | null;
  openingHours: OpeningHours | null;
  photos: PlacePhoto[];
};

export type AdminParkingSpot = {
  id: string;
  name: string | null;
  address: string | null;
  location: Coordinate;
  parkingType: string | null;
  hourlyFee: number | null;
  supportsCar: boolean | null;
  supportsBike: boolean | null;
  capacity: number | null;
  availableSpaces: number | null;
  availabilityStatus: AvailabilityStatus;
  verificationStatus: 'verified' | 'unverified';
  source: string;
};

export type RouteResult = {
  geometry: {
    type: 'LineString';
    coordinates: [number, number][];
  };
  distanceMeters: number;
  durationSeconds: number;
};

export type NavigationStatus =
  | 'idle'
  | 'destination_selected'
  | 'driving'
  | 'parked'
  | 'walking'
  | 'arrived';
