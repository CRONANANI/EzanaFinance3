/**
 * Consumer Spending: factual notes on what each Census category measures and does not
 * (Dec 4 2026, moved here in the Dec 5 redesign). Methodology only: no forecasts, and
 * no claims about any company's revenue.
 */
export const CONTEXT = {
  '44X72':
    'Sales of all retail stores, nonstore retailers and food service businesses in the United States. It covers goods and restaurant spending, not services such as housing, health care, travel or financial services, so it is a part of household consumption, not the whole of it.',
  441: 'New and used vehicle dealers and parts stores. Vehicle prices and financing conditions move this category strongly; it is the largest swing factor in the monthly total, which is why Census also publishes the total excluding autos.',
  442: 'Furniture and home furnishings stores. Demand here tends to follow housing turnover and big-ticket discretionary budgets.',
  443: 'Electronics and appliance stores. Online sales of the same goods by nonstore retailers are counted in nonstore retailers, not here.',
  444: 'Building material and garden equipment dealers, including home improvement centres. It reflects home improvement and repair spending, and some contractor purchases.',
  445: 'Grocery, specialty food and beer, wine and liquor stores. Food at home is a staple purchase, so sales tend to track food prices more than discretionary appetite.',
  446: 'Pharmacies, drug stores and other health and personal care stores. Prescription drug prices affect it; it does not measure health care services spending.',
  447: 'Gasoline station sales, including convenience items sold there. Fuel prices drive most of the movement, so higher sales can mean higher prices rather than more gallons.',
  448: 'Clothing, shoe and jewelry stores. Online apparel sales by nonstore retailers are counted under nonstore retailers.',
  452: 'Department stores, warehouse clubs, supercenters and other general merchandise stores. A store is classified by its main line of business, so a single chain can sit in one category while selling across several.',
  454: 'Nonstore retailers: electronic shopping and mail-order houses, fuel dealers and direct sellers. It is a broad view of demand through nonstore channels, not a direct measure of any one company’s revenue.',
  722: 'Restaurants, other eating places and drinking places. It is the only services-type category in the total, and a common read on discretionary spending outside the home.',
};
