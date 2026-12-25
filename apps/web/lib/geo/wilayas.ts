/** Seats of the 58 wilayas: code, French name, Arabic name, latitude, longitude (about 5 km precise). */
export const WILAYAS: readonly (readonly [number, string, string, number, number])[] = [
  [1, 'Adrar', 'أدرار', 27.87, -0.29], [2, 'Chlef', 'الشلف', 36.17, 1.33],
  [3, 'Laghouat', 'الأغواط', 33.8, 2.87], [4, 'Oum El Bouaghi', 'أم البواقي', 35.88, 7.11],
  [5, 'Batna', 'باتنة', 35.56, 6.17], [6, 'Béjaïa', 'بجاية', 36.75, 5.06],
  [7, 'Biskra', 'بسكرة', 34.85, 5.73], [8, 'Béchar', 'بشار', 31.62, -2.22],
  [9, 'Blida', 'البليدة', 36.47, 2.83], [10, 'Bouira', 'البويرة', 36.37, 3.9],
  [11, 'Tamanrasset', 'تمنراست', 22.79, 5.52], [12, 'Tébessa', 'تبسة', 35.4, 8.12],
  [13, 'Tlemcen', 'تلمسان', 34.88, -1.32], [14, 'Tiaret', 'تيارت', 35.37, 1.32],
  [15, 'Tizi Ouzou', 'تيزي وزو', 36.71, 4.05], [16, 'Alger', 'الجزائر', 36.75, 3.06],
  [17, 'Djelfa', 'الجلفة', 34.67, 3.26], [18, 'Jijel', 'جيجل', 36.82, 5.77],
  [19, 'Sétif', 'سطيف', 36.19, 5.41], [20, 'Saïda', 'سعيدة', 34.83, 0.15],
  [21, 'Skikda', 'سكيكدة', 36.88, 6.91], [22, 'Sidi Bel Abbès', 'سيدي بلعباس', 35.19, -0.63],
  [23, 'Annaba', 'عنابة', 36.9, 7.76], [24, 'Guelma', 'قالمة', 36.46, 7.43],
  [25, 'Constantine', 'قسنطينة', 36.37, 6.61], [26, 'Médéa', 'المدية', 36.26, 2.75],
  [27, 'Mostaganem', 'مستغانم', 35.93, 0.09], [28, "M'Sila", 'المسيلة', 35.71, 4.54],
  [29, 'Mascara', 'معسكر', 35.4, 0.14], [30, 'Ouargla', 'ورقلة', 31.95, 5.33],
  [31, 'Oran', 'وهران', 35.7, -0.63], [32, 'El Bayadh', 'البيض', 33.68, 1.02],
  [33, 'Illizi', 'إليزي', 26.51, 8.48], [34, 'Bordj Bou Arréridj', 'برج بوعريريج', 36.07, 4.76],
  [35, 'Boumerdès', 'بومرداس', 36.76, 3.48], [36, 'El Tarf', 'الطارف', 36.77, 8.31],
  [37, 'Tindouf', 'تندوف', 27.67, -8.15], [38, 'Tissemsilt', 'تيسمسيلت', 35.61, 1.81],
  [39, 'El Oued', 'الوادي', 33.37, 6.86], [40, 'Khenchela', 'خنشلة', 35.44, 7.14],
  [41, 'Souk Ahras', 'سوق أهراس', 36.29, 7.95], [42, 'Tipaza', 'تيبازة', 36.59, 2.44],
  [43, 'Mila', 'ميلة', 36.45, 6.26], [44, 'Aïn Defla', 'عين الدفلى', 36.26, 1.97],
  [45, 'Naâma', 'النعامة', 33.27, -0.31], [46, 'Aïn Témouchent', 'عين تموشنت', 35.3, -1.14],
  [47, 'Ghardaïa', 'غرداية', 32.49, 3.67], [48, 'Relizane', 'غليزان', 35.74, 0.56],
  [49, 'Timimoun', 'تيميمون', 29.26, 0.23], [50, 'Bordj Badji Mokhtar', 'برج باجي مختار', 21.33, 0.95],
  [51, 'Ouled Djellal', 'أولاد جلال', 34.43, 5.06], [52, 'Béni Abbès', 'بني عباس', 30.13, -2.17],
  [53, 'In Salah', 'عين صالح', 27.2, 2.48], [54, 'In Guezzam', 'عين قزام', 19.57, 5.77],
  [55, 'Touggourt', 'تقرت', 33.1, 6.06], [56, 'Djanet', 'جانت', 24.55, 9.48],
  [57, "El M'Ghair", 'المغير', 33.95, 5.92], [58, 'El Meniaa', 'المنيعة', 30.58, 2.88],
];

/** Wilaya whose seat is at a stored position, within the table's precision. */
export function wilayaAt(latitude?: number | null, longitude?: number | null): number | null {
  if (latitude == null || longitude == null) return null;
  const near = WILAYAS.find(
    ([, , , lat, lng]) => Math.abs(lat - latitude) < 0.06 && Math.abs(lng - longitude) < 0.06,
  );
  return near?.[0] ?? null;
}
