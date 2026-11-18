/**
 * One representative area code per US state/territory, for the Rent Number
 * modal's optional "State" picker — this is the value actually forwarded as
 * CreateRentalDto.areaCode (see RentNumberModal), not a real per-state
 * catalog of every area code that state has. Good enough for "give me a
 * number that looks like it's from New York", which is the real use case;
 * a state with several area codes just gets its single best-known one.
 */
export interface UsStateAreaCode {
  label: string;
  areaCode: string;
}

export const US_STATE_AREA_CODES: UsStateAreaCode[] = [
  { label: 'Alabama', areaCode: '205' },
  { label: 'Alaska', areaCode: '907' },
  { label: 'Arizona', areaCode: '602' },
  { label: 'Arkansas', areaCode: '501' },
  { label: 'California', areaCode: '213' },
  { label: 'Colorado', areaCode: '303' },
  { label: 'Connecticut', areaCode: '203' },
  { label: 'Delaware', areaCode: '302' },
  { label: 'District of Columbia', areaCode: '202' },
  { label: 'Florida', areaCode: '305' },
  { label: 'Georgia', areaCode: '404' },
  { label: 'Hawaii', areaCode: '808' },
  { label: 'Idaho', areaCode: '208' },
  { label: 'Illinois', areaCode: '312' },
  { label: 'Indiana', areaCode: '317' },
  { label: 'Iowa', areaCode: '515' },
  { label: 'Kansas', areaCode: '316' },
  { label: 'Kentucky', areaCode: '502' },
  { label: 'Louisiana', areaCode: '504' },
  { label: 'Maine', areaCode: '207' },
  { label: 'Maryland', areaCode: '410' },
  { label: 'Massachusetts', areaCode: '617' },
  { label: 'Michigan', areaCode: '313' },
  { label: 'Minnesota', areaCode: '612' },
  { label: 'Mississippi', areaCode: '601' },
  { label: 'Missouri', areaCode: '314' },
  { label: 'Montana', areaCode: '406' },
  { label: 'Nebraska', areaCode: '402' },
  { label: 'Nevada', areaCode: '702' },
  { label: 'New Hampshire', areaCode: '603' },
  { label: 'New Jersey', areaCode: '201' },
  { label: 'New Mexico', areaCode: '505' },
  { label: 'New York', areaCode: '212' },
  { label: 'North Carolina', areaCode: '704' },
  { label: 'North Dakota', areaCode: '701' },
  { label: 'Ohio', areaCode: '614' },
  { label: 'Oklahoma', areaCode: '405' },
  { label: 'Oregon', areaCode: '503' },
  { label: 'Pennsylvania', areaCode: '215' },
  { label: 'Rhode Island', areaCode: '401' },
  { label: 'South Carolina', areaCode: '803' },
  { label: 'South Dakota', areaCode: '605' },
  { label: 'Tennessee', areaCode: '615' },
  { label: 'Texas', areaCode: '713' },
  { label: 'Utah', areaCode: '801' },
  { label: 'Vermont', areaCode: '802' },
  { label: 'Virginia', areaCode: '703' },
  { label: 'Washington', areaCode: '206' },
  { label: 'West Virginia', areaCode: '304' },
  { label: 'Wisconsin', areaCode: '414' },
  { label: 'Wyoming', areaCode: '307' },
];
