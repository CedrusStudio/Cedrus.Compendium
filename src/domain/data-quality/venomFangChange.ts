export const venomFangCooldown = 4;
export const venomFangName = "Kły Jadowe";

/** Hashes bind the identity [collection, id] and both reviewed snapshots, including cooldown. */
export const venomFangCorrections = [
  {
    grade: 1,
    target: "6a295cdb4abbf5a4b8f6c8326f35f283d54e5008e4646216b163c87e8a93ea27",
    before: "8521c22ad5c44f07c2480b2de0e2dd17368414bf9a2b3bb9ed72bbf10202fd7e",
    after: "ed9e90b06afb53b56ca1beebfc9e000ea702181c76a5751dde1f37a76ee6d28d",
  },
  {
    grade: 2,
    target: "01289365c93a4dbe2c0bb2ef25f812e8ab72dd7a22b01c5d115571c2e08d6988",
    before: "3c9a277e7f924c022e9cbabd9d4a301be5f934f464190e72db494539633bbd97",
    after: "c92e1e0f6de8ed241dcc87b2bf9893617f8b5260f37949e2b4118997c51db210",
  },
  {
    grade: 3,
    target: "423362b2ed0bf468a54e67aba017903446d535774e36bb88d492e24f5e87bec5",
    before: "22d2a34fab45d7e482a082ed555f6da1dfba5c9cfbd9241175a66cb1d08e65e4",
    after: "b0e458dcf422d55ef811db207273417795bb27d277a7fdcec163498466264c0b",
  },
] as const;

export function venomFangDescription(grade: (typeof venomFangCorrections)[number]["grade"])
{
  return `Jeśli cel straci PŻ, wykonuje test Refleksu o ST ${grade + 6}. ` +
    `Po porażce wykonuje test Wytrwałości o ST równym ${grade + 7} plus liczba znamion jadu. ` +
    "Za każdy punkt poniżej ST w tym drugim teście cel traci 1 pkt obrażeń na kość i 1 pkt uników, " +
    "otrzymuje 1k4 obrażeń śmiertelnych i zyskuje 1 znamię jadu. Kary i znamiona utrzymują się do końca walki.";
}
