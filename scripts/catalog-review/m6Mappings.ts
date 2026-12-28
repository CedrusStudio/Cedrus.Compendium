import { shadowSpikesTest, shadowSpikesUnsupportedReason } from "@/domain/data-quality/shadowSpikesReview";

const alcanlorReason = "Lab nie rozlicza oddzielnie utraty Inicjatywy atakującego przy ataku i utraty Inicjatywy użytkownika postawy w każdej jego własnej turze.";
const virtonaReason = "Lab nie skraca odnowień o rundę z zastosowaniem minimum zależnego od rangi postawy, zachowaniem krótszych czasów i limitu jednego użycia na walkę.";
const zondroReason = "Lab nie rozlicza osobnej Niewrażliwości, która odrzuca wyłącznie widmowe kości atakującego.";

export const m6Mappings = [
  {
    model: "Maneuver", name: "Cieniste Szpile", grade: 1,
    description: "Atak dystansowy +3, zasięg 11 kroków. " + shadowSpikesTest("Trafiony cel", 7),
    unsupportedReason: shadowSpikesUnsupportedReason,
  },
  {
    model: "Maneuver", name: "Cieniste Szpile", grade: 2,
    description: "Atak dystansowy +6, zasięg 13 kroków. " + shadowSpikesTest("Trafiony cel", 8),
    unsupportedReason: shadowSpikesUnsupportedReason,
  },
  {
    model: "Maneuver", name: "Cieniste Szpile", grade: 3,
    description: "Atak dystansowy +7, zasięg 15 kroków. " + shadowSpikesTest("Trafiony cel", 10),
    unsupportedReason: shadowSpikesUnsupportedReason,
  },
  {
    model: "Maneuver", name: "Jager", grade: 1,
    description: "Dodaj do strzału wybraną widmową kość obrażeń od k2 do k30. Od wyniku testu trafienia odejmij rangę tej kości pomniejszoną o 2, minimum 0.",
    unsupportedReason: "Lab nie rozlicza wyboru widmowej kości od k2 do k30 dołączanej do tego samego strzału ani kary wyłącznie do testu trafienia. Kara to ranga kości pomniejszona o 2, z minimum 0.",
  },
  {
    model: "Stance", name: "Postawa Alcanlorów", grade: 1,
    description: "Atakujący cię przeciwnik traci 1 Inicjatywy. W każdej własnej turze tracisz 1 Inicjatywy.",
    unsupportedReason: alcanlorReason,
  },
  {
    model: "Stance", name: "Postawa Alcanlorów", grade: 2,
    description: "Atakujący cię przeciwnik traci 2 Inicjatywy. W każdej własnej turze tracisz 2 Inicjatywy.",
    unsupportedReason: alcanlorReason,
  },
  {
    model: "Stance", name: "Postawa Alcanlorów", grade: 3,
    description: "Atakujący cię przeciwnik traci 3 Inicjatywy. W każdej własnej turze tracisz 2 Inicjatywy.",
    unsupportedReason: alcanlorReason,
  },
  {
    model: "Stance", name: "Postawa Sokoła", grade: 3,
    description: "Zyskujesz dodatkową kość broni przeciw przeciwnikowi, z którym wygrasz cztery testy sporne Fechtunku lub Fortelu łącznie albo trzy z rzędu.",
    unsupportedReason: "Lab nie liczy łącznych zwycięstw i serii przeciw danemu przeciwnikowi ani nie przyznaje dodatkowej kości broni w atakach na tego przeciwnika.",
  },
  {
    model: "Stance", name: "Postawa Virtona Lenter", grade: 1,
    description: "Skróć odnowienie manewrów o rundę, do minimum 4 rund. Krótsze czasy i limit jednego użycia na walkę pozostają bez zmian.",
    unsupportedReason: virtonaReason,
  },
  {
    model: "Stance", name: "Postawa Virtona Lenter", grade: 2,
    description: "Skróć odnowienie manewrów o rundę, do minimum 3 rund. Krótsze czasy i limit jednego użycia na walkę pozostają bez zmian.",
    unsupportedReason: virtonaReason,
  },
  {
    model: "Stance", name: "Postawa Virtona Lenter", grade: 3,
    description: "Skróć odnowienie manewrów o rundę, do minimum 2 rund. Krótsze czasy i limit jednego użycia na walkę pozostają bez zmian.",
    unsupportedReason: virtonaReason,
  },
  {
    model: "Stance", name: "Postawa Zondro", grade: 1,
    description: "Odrzuć jedną widmową kość atakującego.",
    unsupportedReason: zondroReason,
  },
  {
    model: "Stance", name: "Postawa Zondro", grade: 2,
    description: "Odrzuć dwie widmowe kości atakującego.",
    unsupportedReason: zondroReason,
  },
] as const;
