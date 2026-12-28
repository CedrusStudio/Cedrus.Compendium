export type TriageCategory = "supported" | "model-gap" | "scope-excluded" | "needs-ruling" | "manual";
export type TriageMapping = "ashenBreath" | "basiliskSenses";

type ReviewGroup =
{
  category: TriageCategory;
  reason: string;
  mapping?: TriageMapping;
  hashes: readonly string[];
};

// Each hash covers the reviewed description and the catalog context. Names,
// identifiers, and source descriptions remain in the private review report.
export const triageGroups: readonly ReviewGroup[] = [
  {
    category: "manual",
    reason: "Test Refleksu przeciw najlepszej z trzech pul skaluje uniki o dwa punkty za oczko przewagi. Powtórzenie identycznego efektu stat odświeża go zamiast sumować, a wybór lekkiego pancerza nie jest warunkiem tego efektu.",
    hashes: [
      "a9ca6d7ca60a8d73c5feeaa45d8ed52f4b158fe430bb80a7673bd60460495afc",
    ],
  },
  {
    category: "model-gap",
    reason: "Cios najpierw traci pięć obrażeń, następnie podwaja część, która przeszła w zdrowie, z osobnym limitem dodatku. Sam mnożnik pojedynku nie ma takiego limitu ani połączenia obu etapów.",
    hashes: [
      "a8829c94904a2edc9f854fe4303a4deda924183733168d33007ab010d3e05fcf",
    ],
  },
  {
    category: "model-gap",
    reason: "Obrona wymusza dwa rzuty jedną wybraną kością przeciwnika i zachowuje mniejszy wynik. Wada rzutu powtarza całą pulę.",
    hashes: [
      "4ae398167f0c478855d1be0cd97df71a826359944d547196ae207889fdd23fd5",
    ],
  },
  {
    category: "needs-ruling",
    reason: "Opis ustala 10% i zaokrąglenie w górę, lecz trzeba ustalić bazę procentu i zdarzenie zużywające reakcję. Mnożnik działa po redukcji i liczy pozostałe tury.",
    hashes: [
      "8ca315b15526f4a1ee1607e32c2a5a73c5ff71e3175c893a5c70f64cd2c9ec54",
    ],
  },
  {
    category: "model-gap",
    reason: "Redukcja zależy od liczby kości broni i obrażeń skierowanych przeciw broniącemu się, a wariant Wojmistrza dolicza jego własną pulę. Dostępne źródła skalowania nie odczytują obu rodzajów kości w tym zdarzeniu.",
    hashes: [
      "5994915d8b636185c66afe277f974b1777c830718292574bd72ee5bd98a084c0", "b261fae35c5155187e5ea66b0138b711cd4fe472314a24a506d8de2576e2fb64",
    ],
  },
  {
    category: "model-gap",
    reason: "Po wygranej w teście z Walką Wręcz po stronie atakującego wartość tej cechy staje się jednorazową premią ciosu. Dodatek płaski do ciosu ma stałą wartość, a powielanie go per punkt cechy nie ma pewnej bramki wybranego profilu.",
    hashes: [
      "948f9999c013acd03410999c0326ad73697ac40eb378904c69d424db546d3847", "3c9b327926eb3eb85fb7eb4c05a6783c1a16c899dbb8a4b38c5ce02779819a88",
      "e52532b43348bd2e959f513fd9fd63b3180f581c2ac7ab50312181dc4fecde48",
    ],
  },
  {
    category: "model-gap",
    reason: "Po wygranym teście dodawana jest widmowa kość przeciw rywalowi walczącemu wręcz. Brakuje widmowego dodatku do ciosu i bramki rodzaju ataku przeciwnika.",
    hashes: [
      "ed8601c31f4301fd61fc185c6d36988bcf060308428e68ef53ecec937301fe57", "186745f728819fb659d16b8391e613da046f2ee64fdb9e9f53f4f4519210a1e2",
      "6b91bdd74dfa729378541325339b7c6d383114185e4c5a7323547a5fa4b0e6c3",
    ],
  },
  {
    category: "model-gap",
    reason: "Reguła przenosi aktualną szansę krytyka w płaski bonus do tego ciosu i blokuje jego krytyki. Efekt wyłączający krytyk nie odczytuje szansy wybranego profilu.",
    hashes: [
      "6ffc299d7d21cd569befb21bec1142ac2d0db5d374b8fb8741e2a6b1ea492780", "a248743302a58423bf840d2c124e4eacb91afe0a3a7bc8008734f7c7fb705d18",
      "10a592314a58fc311eecab8fbeb07bbecb65c866aa5893a5796d2cb35acf7f3c", "dfa5375c9f79b52a2dde3dcd76e03f963b4068adc78b9d7c5e3eb6d1aa337c2b",
      "5120df0bcdcca044d68845f64fcd9460391f308cd00abe954854497c7ee7a183", "afddbebdfdf5328b4d810153ef5ad08344e1bda1c4569e7af0d3d871a86bc035",
    ],
  },
  {
    category: "model-gap",
    reason: "Jedna kość widmowa należy do tego samego ciosu w rozmiarze podanym dla rangi. Dodatkowa kość z efektu roll jest zwykła i może zostać usunięta przez Niewrażliwość.",
    hashes: [
      "1af797f4d7c94dc03c879e3d1364fd54714ac10609478da5bdbd76898da282f3", "5ed4f29fa670ab7b4bff0b373910ebf745d5a60b653610a18bcc54ddcee9254e",
      "c94ffa214a5cc1d666e70e95936a698a542b9ec75621f2054db64bfd5c4f1327", "e8481134ae90dbd13608f684ae3d5cf134f31e27c9da1b4df9e6392f5185c2b5",
      "6ab0af42b2b0ed034176a5054f9c83d19e45ac7b07d1e4d5628c9308e572d9d1", "0c34b74f0d9dccf3f1b1f15c86bb2f044a35f71f7983472c1fd09ab0ead508de",
      "a8b9906646e779fa7783a0d725c193f566be9bdbd1bf80ffac877889783d7bb4", "39e27ebf9755a53799d8203dd4dde518289821a8ca75f37e2152974b71a16651",
      "602e9c9f1c2e741f80eebeea8c5c7b01aa7152613323e0a0e4f028dce96a1499", "fcf4a0436e0929d84e7edd00ed32be5e50a6311cb355e7da1a4505d905ff88d6",
      "7233824ec03385d696f75258cf8b3817246f993a104448dad31eb0361be94f4f", "7d0ca626a458454f3b639571f219cbf53b3ae36f214ab89be712295a8f56c21e",
      "9ff3daac1464801ce8a0ee29fdedf6e304586780e2c2ce3969813cc89da1b6a8", "739745d4f4d4b38021dfdffeb0138c6f4fa14e36326b401cc3660bc5441b5012",
    ],
  },
  {
    category: "model-gap",
    reason: "Obrona zyskuje wartość innej statystyki. Stałe efekty nie przeliczają tej wartości na punkty wskazanej warstwy przy rozpatrywaniu obrony, a powielanie równych punktów odświeża zamiast dodawać.",
    hashes: [
      "47a4a3e30f49bba0322d41ee7fce7387e3eedb6f7518b0d599122dc5b1215457", "a9f65ba3395ec2cb544f5c3d8be259329f74e5c83fd48e5fc0bb744c91231382",
      "e4fd3f4cfa166b1e079a2ac91210681738c51358eeff1c38c70c3093cdbd7922", "3ade53961bc3a6dd0986777d03d9f7a7b78da394a94cc592c62271bc9e3401bb",
      "36bdcfea7996f7df77447bbe7934ccd799b43d7eef948da86c2214264ad3306f", "8a48b71bd5dcd4e43661620e19ad87a8626bcacf2d890d6df4c4bd3fb094f556",
      "57c4e08c5c68c43979534a59ff3eddb4ac0156442e04768ea48af744409a7a7c", "f62af69d361a5e7aa92b72781fe63e38846eccbe2c912e562189bb6971427409",
      "1bec2619d502e4f4833f7def305df8716fa108f4b6e46385ed37abfdea300a75", "b194a8cc4897c7cfbaa06600cb541c3c85646c6d53eaae4c581ceebb24c52237",
      "b46787fda49f6052d73f9754ccfc34abf3a27628ce96cd44aac1293c8d821ffa", "56c81296c26aa4ff78034795838465b25dc9dc98a5adcdfb5eac407cdf909ab0",
      "8e24cb3e4af78861eec72043b091079ef05eb301dc9cd455f0e70a7107f85871",
    ],
  },
  {
    category: "model-gap",
    reason: "Wygrany test zmienia sposób redukcji bieżącego ciosu na bezpośredni. Efekt damage tworzyłby nowe źródło zamiast zmienić kategorię ciosu.",
    hashes: [
      "20e4a7afcfdbb9162c8b151df472e00c0ee93b7c491d1cd3b07cb53992b107e5", "23c716e0bed62e14950a4467d129bde4142e5da2f11ec920af934d33102295cc",
    ],
  },
  {
    category: "model-gap",
    reason: "Po wygraniu testu Fechtunku siła krytyka wybranej broni staje się bonusem ciosu. Płaski dodatek roll nie potrafi pobrać wartości krytyka w czasie rozstrzygnięcia.",
    hashes: [
      "ac643fa65b7eb259077b6772c06410b7223735aee06d1e9b806787debbc2cc81",
    ],
  },
  {
    category: "scope-excluded",
    reason: "Bonus zależy od celowania w poprzedniej rundzie z zachowaniem tego samego celu. Pojedynek nie prowadzi deklaracji celowania i gotowości takiego strzału.",
    hashes: [
      "b7ff1b56dad57f4e9cbb75afa4f027f988b2495cea8aaf8e19a9451414900809", "7c0dc9ad11a63c0500a588c72a2eed5967f4b585d3ab399320a44074c3e15380",
      "a20ff512791b00f84e2dffbc948a454fa5659aa2ebecc9f709f10c31b8d72e06", "fc307d7f972185b0b2f6e4a98c626dcfb7a2914b292ff7902fb1dee135c33a59",
      "c18e8d79db13c3626a5698c6946225c7ff7fb77b9e65252ec97eb34b0865f24f",
    ],
  },
  {
    category: "model-gap",
    reason: "Najpierw cios ma przebić redukcję, następnie przegrany test Wytrwałości dodaje skutek za oczka straty. Zwykły save jest wykonywany przy deklaracji i nie widzi wyniku ciosu.",
    hashes: [
      "a5ee0a185ce2cea5b45c1854887f8d76bdb195e735c4cdb792a706d6456e8a17", "355993c2698257a0cfa449156037647c24a7f1ca7fda50b61e1dc3c2976f0092",
      "7666089ae8bf6fd266714398712ea796d1ab864b85aa34a9caa9c0ee87fa3d00", "d6d04a68412e4906aadda935f0622a3829058a985ebb58aa6d065cdef43ca806",
      "a0d7bc2baafb67576d3b5e4151f75b3fce181ccb94f19cc9a7d8db6889f31ced", "887c26d77ce2c3596153a9a08c7c43931d0d5533ab2f9a1d3d2b70d7ef2619a5",
    ],
  },
  {
    category: "model-gap",
    reason: "Nadnatychmiastowa dźwignia wymaga wcześniej wygranego testu o wskazaną przewagę, a dopiero nowy test może wytrącić broń. Efekt kontroli nie sprawdza poprzedniego testu i nie wybiera wytrącanej broni.",
    hashes: [
      "b05157398f75805ea892d873d2ce2779698286469b8d6e22689da126421ec050", "12f9df037989e6ab8602e90780b6ff0b39f00e44a301323669e50c554832f8e8",
    ],
  },
  {
    category: "model-gap",
    reason: "Reguła przelicza obrażenia innego nazwanego źródła w momencie jego rozstrzygnięcia. Ogólne efekty nie zmieniają wyłącznie wyniku wskazanej Riposty lub Ukratkowego Ataku.",
    hashes: [
      "6539787fda7fd7b8597ad036891a71c359b554d0011b419cad078d6106463a89", "57029ef72e810924d04785252221a1345d8de70c337a244c61dff577603d6527",
    ],
  },
  {
    category: "model-gap",
    reason: "Zagranie otwiera już wygrany Fechtunek lub Fortel, następnie test Walki Wręcz może dołożyć widmową kość. Brakuje związania z wcześniejszym zdarzeniem i widmowego dodatku.",
    hashes: [
      "cac851535fd6621963580a30598bf4ac3261f3b54450210c961ccb865d862aed", "93e9d51b2d2d574f998f102baa8bc163977eb9e77c7193ea4fb0d22796c016d5",
    ],
  },
  {
    category: "model-gap",
    reason: "Zmiana dotyczy wskazanego testu i jego rzutu, a pole stat zmienia całą wartość cechy. Brakuje celowania w to okno testu oraz odpowiednich modyfikatorów kości i testu.",
    hashes: [
      "d9ac36845527243f9ae93c4d6bfa4e9d4d6a7dc7b3a339780b19785d21ddb993", "86d3e1e7825396a82450394eef00b347163adbdf6ad49bf6f6bea4836b177b2e",
      "28ff117e238b610e7062bf3afc389493f1cafecbb523dbf2510ff5171985d046", "f5400582ebe597e68416ab034dccc08bdd2f4bd4186eb7f047b17889813f371c",
      "3b45458e263b5ec808df271e0d7b4514098a4b08f7923edb8cb4072120ec789f", "c0879f7b1b408444bd783aeb5511bfc3d8b75d4ce0e4e20c58709ad8058f43b0",
    ],
  },
  {
    category: "model-gap",
    reason: "Gracz wybiera zmianę już rozstrzygniętej inicjatywy kosztem jednakowej Precyzji dla najbliższego strzału. Efekty nie obsługują tej wymiany ani zmiany bieżącej kolejności.",
    hashes: [
      "fdc163f33fd1cc3d43bdeeaf7fb9f074baa68257623fea88ea68f8d2408d0ec2", "6738b68fa6844d6a5088f19f431547480a92109ed64e2235aa969819735a3ece",
      "ded9f5a846b77cace5215d6706d6c4edb5b425d44e978b9c53cbf2ae0de741e0",
    ],
  },
  {
    category: "model-gap",
    reason: "Przewaga w teście dyktuje liczbę lub rangę widmowych kości dokładanych do rozpatrywanego ciosu. Brakuje takiej kości w efekcie roll.",
    hashes: [
      "c95fe837def306d68a53a5c8e30f8ea3769255ff7373cfb391778d66a78d6723", "cae407d25d04235a18810d1db7a4fde569ef788a0b9ad31339ba1ec3fc0f61ac",
      "40b47db69fa52118f0d29c54a2fe74c97ae1be6e9a115cd616acd759551b75cf", "cf52a718588ea23abc4bd4131279b2b5c6b4b9c4fcd60c20d923f2b1f086a07c",
    ],
  },
  {
    category: "scope-excluded",
    reason: "Skutek wymaga wyznaczenia promienia i odległości od źródła, a potem rozliczenia celów w obszarze. Pojedynek nie odtwarza tej geometrii.",
    hashes: [
      "da5ad434819f79cf77086b03e5d1930b733195e69bdea041d06654ea326afbb2", "8588653c14f9166807dc6b80cc11a63aebb39fcb767f98129cf6c74daeec5467",
      "f57bfba705535f33663f42560bd679a6c9016e3a0744b30c412134c4bd354279", "dd85fa6998f6563435ef935332c12e896dcba07533e8d10fc7a1f140f0547401",
      "f53f8ee3c134dbc1e019398cfa081b4ea07f438c08f0de41af21a8b27f447f3e", "1e9d822a6af7c913eae8401434854bea33d30687ec44850fc696082c7285bff4",
      "ddb9f2dfca81692e2dcc37a4a1332335d2949fc2bf5530f0dbe1629ff3b6c78c", "0661d76e71f3c8ccbe2bb5e2af8536b7f452f2ff734d7113148cf76e0bd5b0aa",
      "8ef189ff78d2daadbd26afb663511463cbb9a53e5140b4b895cbf381c768c2d5",
    ],
  },
  {
    category: "scope-excluded",
    reason: "Choroba ma się dołożyć dopiero po zranieniu w zdrowie. Ogólny status pojedynku nie rozlicza mechanizmu choroby ani tego warunku po rozstrzygnięciu.",
    hashes: [
      "9264b47bb858474367ccd0c80771916c166ed22f3cd241013d21847bd209eefd",
    ],
  },
  {
    category: "model-gap",
    reason: "Zwycięstwo w teście Fortelu przenosi Siłę przeciwnika w bonus rozpatrywanego ciosu. Samodzielne damage rozliczyłoby dodatkowe źródło, a roll nie ma źródła z cechy przeciwnika.",
    hashes: [
      "51f4d6f378a888d01857dfd685e78515b970e1b09d33536a4887fb7b94c6d9cf", "6b95cddf9b40be5715be0ace5c33379a7d6914342646e4b8629af0fce4a9a34b",
      "7983f2ff4a03c0d7ac5d4d02684f085356fcec0cb7b71d88fc1849eeed1e363e",
    ],
  },
  {
    category: "needs-ruling",
    reason: "Redukcja ma być równa Sile lub Zręczności. Trzeba ustalić wybór statystyki i czas przydziału tak obliczonej redukcji.",
    hashes: [
      "ced0872fb9720d1985346b61bf17d0d4a18b65559cac5f622769409c579ce92f",
    ],
  },
  {
    category: "model-gap",
    reason: "Chwyt wymaga kolejnych przeciwstawnych testów z rosnącą karą oraz różnych zakazów i zmian obrony dla obu stron. Jeden status kontroli nie odtwarza utrzymywania i zwolnienia chwytu.",
    hashes: [
      "5ee64db3b9543f426f906814c0658bb13905b1e4869b277892a5a79491540d3f",
    ],
  },
  {
    category: "model-gap",
    reason: "Dodatkowa kość jest widmowa, a jej ranga wynika z wartości wskazanej statystyki albo puli wybranego profilu. Roll przyjmuje stałą rangę zwykłej kości.",
    hashes: [
      "83694906b4e898e5d5ec0e96ef854051938dfd18b1ad7c964ab116c75da6e24a", "377af176eba513cb7b740e1f93d16b09f090d80b18f64e8a0b8d63ba285687c4",
      "e30662f12cd6d6cba35cf7188ad350e35ddf1d3a3297377afce74ef46257a1b7", "93604e12212273ef4637d47f0445efaaab34c1837fca7f966212e3e81c18d956",
      "a7b7e62e05380d570b72ce168cfa3e0bfa793e8e48af5de5dc4a270cfe8aee9c", "33baca9cf84e058c6af92aa98edb890da43b74e19cf989b8be3864f033dc5c22",
      "cef5aca7a55815b2d28f9c0790f6278236e5248958ab75c943b7b0a45381aacf", "ed09b12057ada2907ac5c56a9017c9714db60c86f87abde8bf2dfd06166207c5",
      "66f1cc4dadb736ab6018039da5a9d28c51ae74431eac1b416063c0ed7642d315",
    ],
  },
  {
    category: "model-gap",
    reason: "Premia redukcji z Walki Wręcz wymaga zapamiętania wygranej w poprzedniej turze o co najmniej cztery oczka. Taki warunek zdarzenia nie jest dostępny.",
    hashes: [
      "02635c84ca842fa47dd48f31cd1f4f91e9e5f4494189bfb59e187b5f168cb363",
    ],
  },
  {
    category: "model-gap",
    reason: "Zmiana dotyczy premii przypisanej do wielu kości i obejmuje odrębną korektę wyniku lub krytyka. Płaska premia ciosu nie zmienia poszczególnych kości ani ich wartości przed odjęciami.",
    hashes: [
      "6bd2326e78f30d25e795cdbabb3a6c122c3e2f08c51cae520992e7e1b7c1fcec", "6b184636955b2c0618e7a8a83c6c60f7cecc0c89a95deef922aef695ff0d2498",
      "2587bda95e1356bdb0f829aed56694493cc51681defc83cea373f68575e87035", "5baa86f686171fb810012f8f606a86a328a478fe669610570a3fc3855aca54ec",
      "88527b997dc04f738be2c146b0472b6f70ee6c9e95330ae90c53366e8e17545d", "faee8cdf186f5b1549ff9f7ec761bbddb434cb9bcaa1d0fc81acc619c246a6d1",
    ],
  },
  {
    category: "model-gap",
    reason: "Osobne przeliczniki redukcji zależą od liczby i rodzaju kości żywego ciosu albo zaklęcia. Brakuje punktu wejścia dla takiej selektywnej obrony.",
    hashes: [
      "91d10ffc85869153c0493154d5a7a1ffb590575c5fba1e9ffe42e2b5e6e1eff5", "04e6d67cd91c3f95838d30f39dd6092b334412cbcae1ce8b397d84797ed07853",
    ],
  },
  {
    category: "model-gap",
    reason: "Premia krytyka powinna dotyczyć właściwych kości jednego ciosu. Efekt stat zmienia krytyk tylko głównej broni na czas działania i nie wymusza właściwego rodzaju ataku.",
    hashes: [
      "fcd78014de50111a99bbd51b51c620026d83c4a477e80fc6e54ebcc429403c71", "1e327ab6e04d55ec69774ad4362c8f514227d429d0277137d0dcb4ca6532d9fa",
      "82e1f2692d95776db60b7f7ab9bde5511adbaed0eb68c16421b4e3768ea2b765", "ce1acc0d9189b4f5c9aff24e824f0f05168142b69210afb5d1c700944c96005e",
      "408c6e50afce6b67d3d99d5a5c7803531abbcd543cd253e5ab4d712ffacc9d2f", "6cffd621c0e04a47f5a767213da496767f09fc971b81e5e1eb5d821c15bcda9f",
      "e593f87256462d067489f3cf81f0f33cb8509dbda9052a523c6e9a7986fa87e2", "c5a8fa5c4539660ecd7d829bf4652f13a885c0ba5ba0f84f2607249ffe78b39d",
      "7d66aa607527829e451b099574b3e1f98d6b27c4d18639f94849f61e30bb6a01", "475453ac34d39e26040411d78bef4b275f39c871efe466493f7c0d20092bcb59",
      "4de8987a91dc22768175755a31735f355883a53c4aee6f410ddf56dbd75b7f3e", "fa55935cad9c33fcb5e744307dd254dd6717f37d72d82d7a286da938a0f352b5",
      "e316e6a11887d666dc6eab9abca9c95463c2aa193e2ba152702e936ecba4cb75", "708044d9d00d480b923f0d6d5a859fbdfa1cbce3f991506a1bc596fbfa1bd9e8",
    ],
  },
  {
    category: "scope-excluded",
    reason: "Po wyniku opisanego testu trzeba obsłużyć odrzucenie lub powalenie oraz ustaloną kolejność i jej próg. Pojedynek nie ma pełnego przebiegu tych zdarzeń ruchowych.",
    hashes: [
      "79564f4063a82d20799b286fc1fa05c0646fe7a3dcaff566a7ed2b2ae2777156", "80ed5d6bdff8888e33727a8ce517d39e78eb7e7d9585c3de45f04b6a9145be20",
      "8f222cc0de9e9b4c3044c47db9584b968d2ccde2a1c8466b92faff4ec799e7b5", "530f1c3f1be23a0be22b233a2912550110b05de8258ecd46015f73a17338990b",
      "8f0cb71a0bc831edc85bf5991ee39a355efd065951088c6d47eebf11cc818acc", "f272dde3bb392ccf46d0146fbcc4f40275bd710f0ac77de881e90ef735d5d757",
      "a848a11e91c67a4185845b99887869cd5c35f25c3d5c1045a0e672670c28a0b4", "556ef79b84aab118c33f7c94ae7573f018c686a589988bc907134e111dd83fea",
      "6ac5421d3a5c8d8805608e3111c69078912faf05e5675e88ab3a7a4dd238d321", "c812076adbfbf9e062623f2658abb405ee261d55a965eae021fc7dce390b10d5",
      "ae8759c75ce877b93b0795a47d6e50bb662e949a304191776598ea60771f03eb",
    ],
  },
  {
    category: "model-gap",
    reason: "Liczba widmowych kości k4 zależy od redukcji kości przeciwnika w tym ciosie. Brakuje źródła z tej reakcji i widmowego dodatku.",
    hashes: [
      "e0cf1365792fb7046cc030163c9957305a586e1a92134d59c40bbc20a865bca0", "672535c16ca7782fc4cd801f345cd403c13ad4479dc6819cb21929631ddba320",
    ],
  },
  {
    category: "model-gap",
    reason: "Widmowy dodatek zależy od rangi aktualnej kości broni, a w wariancie Czempiona zmienia też premię na kość broni. Stała zwykła kość odpada z powodu kategorii i czasu odczytu.",
    hashes: [
      "776674f0c64882e0dd328098de82c114c1f7d045ac3507b4f46b1c48f5067f4a", "43ee61a3f4ec944fc6c17112796d3d42ee826ba8ced76e8f78e1c1f80f9e75bd",
      "053a65042292ad5703d706833e4f17dd25a289a2f1919f024ccc489e9092f034", "543cd2bb78b7d462f23a146bf892397481f01c3dd0bc3f99993e215751c6a14a",
    ],
  },
  {
    category: "model-gap",
    reason: "Reguła zmienia rangę kości broni w wybranym ataku. Stat diceGrade dotyczy głównej broni i trwa przez całe okno zamiast zużywać się przy wskazanym ataku.",
    hashes: [
      "a5379c9e5136d6472d43383b2197c894e6737e52e2343d2b14bed58e1c751cd2", "5c240bb1ad18912b49ba9e5d229afffcb9a80fdbaa0764cac7517b860a0b2224",
      "b61744b5771cb7dcddc4eccd57dcddc7b3f4fce611b6706c36f1dcff62281cad", "bde7c97539e8c25c4eed6415dc7920bdd3dc89ca1d7c3f9bf68d404f369ee57c",
      "ef3398ef5d1337e7b672fbffd5b8960c67f3c769c9afebcc43aee06999234a0b", "c61b57c4aad6bda67cd6e9afc5365e393b46a512e0ab9aca1874fa57c1b2ae42",
      "f9e0b4ce55e72ba4f745b2674f8c91c13b87d778cedbcb3f23701e4d8a5e91cf", "2da4d9a8b62b566a9d61a0774c05fa601dd92c8138a202046c197c2d801d9031",
      "12f6ce190e8a7d2c66dbd8819b8c4758f2ae95997f92e07f7b6ca57f8e9a312f",
    ],
  },
  {
    category: "model-gap",
    reason: "Przewaga co dwa oczka w teście ma dodać trzy obrażenia do jednego ciosu wręcz. Zagnieżdżony roll nie ma bramki wręcz w dostępności manewru, a zwykłe damage tworzy nowe źródło.",
    hashes: [
      "5bdc4c4c3c5e5267876d04ba3f852c55bf82fac8815c388102df1d87e1e2827e", "03bb3b2f719451a861380118b4e73d5e0b6127acad2979a26b6ac930cda0b1b2",
      "d050bf25facb1bb0444ee97c4de91cb8722ae8efb5ae5fbd33806a53972bf75c",
    ],
  },
  {
    category: "model-gap",
    reason: "Przewaga w złożonym teście dodaje obrażenia wyłącznie przeciw Walce Wręcz. Pojedynek nie wymusza tego ograniczenia od strony wybranego ataku przeciwnika dla efektu ogólnego.",
    hashes: [
      "4628ad06822ac07e36bc3070da82f4b08b357837d5cb62c0378f2f8ee874eb5a", "d88a46240ff018de1df7d85ce9133e2a5c6966b9ea93ff2bb58ea37f6d8c9585",
      "434dd00587eaf0cb8eb2a805430f2f8674d17000ae8506d82225415e60c5cc3f",
    ],
  },
  {
    category: "model-gap",
    reason: "Podwojenie dotyczy wyłącznie premii konkretnej postawy lub grupy postaw. Stat dodatni nie zna pochodzenia premii, a mnożnik zmienia cały wynik obrażeń.",
    hashes: [
      "d2e2730c6758060f33aa27a1700337a400dbb66fc16ca431412d2c20d5ce942e", "55b07d37e1e8c4324d83a6a6ac145bd9c8310a8159ec21e50a41e6469f384300",
      "a2412edc133bc92d1859b7b821f8a2baeecd4b1f0dce889477ac951423997d58",
    ],
  },
  {
    category: "model-gap",
    reason: "Po trafieniu strzałem z karą kolejny atak rywala ma zużyć jednorazowy debuff. Ogólny debuff nie czeka na wynik tego strzału i wygasa względem zegara.",
    hashes: [
      "3c1bae277f2d1712e4071e5a4d2440b016c0a37fd5c7b33ce67dc0bc725e2433", "1435ac0317a40bf23ec0da3547ecb6fd9098dc28754c81c9ef229fac2ee5a387",
      "9eb7f2f84a78e70d72010e16b55f51234be2ffa0423a1a35e32e857c8f341365", "591acc17f4f01cf5d989ee21d94c272a37ebe65997a0a58b59290e4357043c71",
      "99894435e57f26924c14e596baf2886ca58eebf8c6f99097b62dfbb12833c552",
    ],
  },
  {
    category: "model-gap",
    reason: "Reguła usuwa kość broni i ustawia wynik kości obrażeń na maksimum. Brakuje ogólnej operacji modyfikacji obu pul wybranego ciosu.",
    hashes: [
      "f8319012f6c01cf82e41af49e9299458fa0557dae3d7be1b41072c8ee176f2cc",
    ],
  },
  {
    category: "model-gap",
    reason: "Skutek modyfikuje wyłącznie konkretną wcześniej odkrytą postawę lub odwołane działanie. Ogólne efekty nie wiążą tego manewru z tamtym zdarzeniem.",
    hashes: [
      "b954c6d9b0ce7cb4f8a06eb10a0a7bc590311728d750a9ff33e690f5925675d5", "42f8e1aea7e135abd540f897a9225520ef66c5389b8ce0c2c17d8d9ab8fab78c",
      "eeb45b4f18a6217eaf5533f74c02891041bddb40052adbdbdb05e4e0b87a1314",
    ],
  },
  {
    category: "needs-ruling",
    reason: "Wskazano dodatkową zwykłą kość obrażeń bez rangi. Przed dobraniem efektu do ciosu trzeba ustalić rangę lub jej źródło.",
    hashes: [
      "48f385533176d93b6032c4e8be4ff43d582dedfc3fd1958360802db91b1f1d72",
    ],
  },
  {
    category: "scope-excluded",
    reason: "Pancerz jest zależny od Siły Zaklęcia i opłacany wyliczanym kosztem, a druga reguła używa minut. Zapis manewru nie ma tego kosztu ani takiego zegara.",
    hashes: [
      "4af292cf2f82ccc78c01898a32dcbbf4993e87c800997a15334cba55d1594b00", "1a4a7615aff830fc83d4ac45f01b31e021c85e83a076d56f37c8a1935bac7c23",
    ],
  },
  {
    category: "model-gap",
    reason: "Oczka przewagi w teście Siły zwiększają ten cios, a próg obrażeń wyzwala osobny test Oszołomienia o zmiennej trudności. Ogólny skutek nie odczytuje rozstrzygnięcia ciosu jako wejścia testu.",
    hashes: [
      "0701217320ab3cded65ed464834c6dd2e1d9ff6525126a66e36a17aab0e953a6", "452d4271f933866047cc44a9a175ea9ab83d4a49b23afd371b8a88b08f09fabe",
      "9af05ec0024713d73b80566cd0a921a1906202cfc422565b99142b4e79b8db40",
    ],
  },
  {
    category: "scope-excluded",
    reason: "Drwina wymusza zmianę celu po teście i zmienia trudność przy następnym użyciu na tej samej osobie. Pojedynek ma jednego przeciwnika i nie rozlicza tej historii.",
    hashes: [
      "7f0de5cf449154a5921267d8841dd38e6a32deda45f17498e285f8771cafd07d", "4f4fe480428ff6152386cf91634f8290bc388fc096cbb5e0e8e36b5b2e993543",
      "81dd60fa0abab952cc4d2892a9719513f073fe52e09f352a7ef1bfc0e8925cab",
    ],
  },
  {
    category: "model-gap",
    reason: "Premia tego ciosu jest równa bazowemu Fechtunkowi lub Fortelowi. Mechanizm stałego dodatku nie rozróżnia wartości bazowej od efektywnej ani nie pobiera jej przy tym ciosie.",
    hashes: [
      "3b10623a6749f614d75ac936eb147484d96e44ba675d04e662c67d624d0e779b", "df3927038f78988a27a57b447fdbf4b036abe4179796a3b8f25b41ffb838e76e",
      "e6d616388226e22f14ad1ca9d83766e27a92be687c1a98aedf6205021728a89f", "79a9ca7d1376b4aa07a72309bb59902889b0799bdb3ecf3f24ded36b2b9b7c04",
      "2f17178c5e73141aa691f15ad56279bb9da81a8a9d38421e04fc9f768796c6f0",
    ],
  },
  {
    category: "model-gap",
    reason: "Dwie wygrane mają zmienić kategorię bieżącego ciosu na bezpośredni. Zagnieżdżenie testów nie nadaje ich skutkowi dostępu do kategorii rozliczanego ataku.",
    hashes: [
      "3dcaf158c12cb2ef2763666e74b46e1c3b38309a769cbf5ebee4d87f4dd5d663",
    ],
  },
  {
    category: "model-gap",
    reason: "Premia do rangi kości broni i koszt Odporności są jedną regułą. Stat zmienia tylko rangę kości głównej broni; nie przyjmuje wyboru właściwej kości ani zakresu jednego ciosu.",
    hashes: [
      "a0b370d770ade4939d8123e8dd436279dc92a2542571162ce890dfa7207f1982", "3fea5ae3cf61b652510386df5a3b106473c64fbe306439c300d9bcf0e5b0adae",
      "80fc1505b15d2ba7854cc94749ab8edde33e871634a9d31c120761d74c2c76ce",
    ],
  },
  {
    category: "model-gap",
    reason: "Gracz wybiera parę kości z różnych rąk; zostaje podwojony wyższy wynik i wyłącznie z tej kości może powstać krytyk. Mnożnik obrażeń nie zmienia wyboru ani krytyka poszczególnych kości.",
    hashes: [
      "d6b9f7f803a7605c244e958fe1f462df5a646de9c240eee4a526b3a2fa6e66b0",
    ],
  },
  {
    category: "needs-ruling",
    reason: "Opis wymienia test sporny Inicjatywy bez puli drugiej strony, a następnie usuwa kości z wybranych ataków. Potrzebne jest ustalenie drugiej puli i chwili odjęcia.",
    hashes: [
      "18b3d41c1790fb6024673bd97d522245326f6afc9ad5f5b3c5112563b9bbae27", "d5332f1461ad35ede6a48d45e7fe04bb637967253cee3f7d809926f24f29fe1d",
      "883b31a552fdb304672d29963238bddd33e6e0209bdb6477d3b3108aef39d1a5", "bad141556b06add13b264811269aea4672de5c46e1ec30ceea40b6186e4c4310",
    ],
  },
  {
    category: "model-gap",
    reason: "Wygrany test dodaje do ciosu widmową kość o randze zależnej od Inicjatywy. Stały roll nie przechowuje tej rangi ani cechy widmowej.",
    hashes: [
      "65d39a54b0ec60afedf79e884f2a573b881b2b7b6eabed23350d270dee682247",
    ],
  },
  {
    category: "model-gap",
    reason: "Zmienia się ustalony wynik Inicjatywy i kolejność w trwającej walce. Tymczasowa zmiana cechy nie poprawia już przydzielonego miejsca.",
    hashes: [
      "12407f63cca5291c4c07a600060c464ab9c2d9e40b68a058e549bab1eeb76009", "b2a6c2260b052ab2bed11be680554335cfbcbd4e1470e47a73072aa2cf366d44",
      "2f607ce08b032832a3e40184f67f1aceaf3c20451cc39037aa82f629dd3ed6ba", "f7529b165c369b0509d1b9fbe539b7dc0b1de2ff575e42410afb37a6b2bf1280",
      "f4441a4e6fe070802a92836dde116c67da5ee3cdd9cffbc88717e04b1a442a27", "718f01fcdeb12ec6d87774decfec2dfa2c169f25b9311d952a947228f0dda7fd",
      "6e34611cf39b52006b40485cd319cd129128aa9a90665bad5dd055d39271e4dd",
    ],
  },
  {
    category: "scope-excluded",
    reason: "Reguła dokłada zwykłą kość k12 do szarży. Wymaga deklaracji szarży wykluczonej z pojedynku.",
    hashes: [
      "c4019da15e29615a8440b95a09e9870bb8bbc96c6a447e2fc45197a524aebba6",
    ],
  },
  {
    category: "model-gap",
    reason: "Opis dokłada do jednego ciosu wskazaną liczbę widmowych kości. Powielenie efektu extraDie dodałoby zwykłe kości i zmieniło działanie Niewrażliwości.",
    hashes: [
      "edd904ce2477cf89f50c9c3dd4d80af219e2dd9fd9395140aeaa00981447f16f", "cc6aead1a332780e1a62a1e818e27e58ee3522ffdce6ff1fcc62d588e0a19786",
      "012e39d046c4c3d6de7630515f54daef082574cb2a76080f13dfa3b977f6f791", "a38ad7d43d258821217f81e43123735976d878540df568bebe159e51e1912106",
      "5c08d2835a552c0ebf81cadf842c4e5dc88c511f329f7091aa54d8a24df093c4", "47375551ed236ba8b26c605a42193d90e55c8046eaa76834801bd5b748cc37f3",
      "1d030ed297d6f7271d70ec2e06a01be76e4ea6deb6514ed54a806a154299d4d0",
    ],
  },
  {
    category: "model-gap",
    reason: "Przewaga w teście zwiększa siłę krytyka tego ataku. Premia stat działa na główną broń, a jej powielanie odświeża identyczny efekt.",
    hashes: [
      "5eddd0897b607ac257a0adc1e4f78192ceb3f47304cb1378b4d49849f85d4821",
    ],
  },
  {
    category: "needs-ruling",
    reason: "Premia jest ułamkiem statystyki i należy do ciosu lub powiązanej obrony. Trzeba zachować podstawę obliczenia oraz ustalić zaokrąglenie i ewentualne minimum.",
    hashes: [
      "f36a192128f1b61652f3bd5d70e8fe8c3023ec1deb281f4b03d819a947974deb", "de7510a6a7134b6ec0b3823302f7eb6d53f764c9cf0ba27c0e9201d653d2aa72",
      "8f2aa339e486c95b239b7e742b13619640b481ee796ee9d5516d7b666cba95b9", "5a9cc4497fc6b940d2148b4639aecac32e81524541aa57e9f54547f66de285b9",
      "9b7976b0018d596c068f556284029e47698fda48592a030625a56fd24600f56d", "55bffcc093c0444729d421ccc6f997d69db16ea542ad50be0b5b22057cdbab8d",
    ],
  },
  {
    category: "model-gap",
    reason: "Wygrana dodaje Wytrwałość do ciosu, przegrana odejmuje redukcję. Ogólny contested ma skutki wygranej i nie wiąże obu rozgałęzień z jednym rozstrzygnięciem.",
    hashes: [
      "4101826e2202103472a3b04a582a010e19a96dfd198782b34221c14b0fe6533e", "e2053119bb0fe4f1095319f250c3b129549f2ce7d7055b54344debc0b91b4425",
    ],
  },
  {
    category: "model-gap",
    reason: "Wymagana jest zmiana wyników wybranych kości wraz z ograniczeniami wyboru i krytyka. Ogólne roll z przewagą lub wadą zmienia całe rzuty, a specjalne reguły są przypisane do innych rodzin.",
    hashes: [
      "d3b109a5a707ff8e2175609b4a52f371c36c21a91cee742f672b2f2c51ed98bf", "9ee81907da0c39e08f68f85cf547224972165488b76240b3eed68f40d8060349",
      "8fee2be17e880f3fe486e7353616401d5daae6b4910fbe39909a4e5e49ff2367", "b3a2127bb0aefd249cd679f4755880687a4d19f05ef0cb809ba34f737d6efff3",
      "8c2b6a556292de415129c3c1c9e002d73f39b264029d08dc18807f5c4fac3e68", "67ab3bb8cd064eb091027db5f5fded408df8adc69248c5951a11a1a03739e4aa",
      "da2c6bdde40b5c4d6c7cb44c2482f5352e17895bd5c28b22906c5696894eca9b", "a9ab85a47ffc3568a7dcb52ccfe2636efdb7644338ac7816e7ce1cde6015ad88",
      "7b721fb12941accfc2a5c460ae6a0f07b45240b4c99bcea7c6ea655b43be5c0f",
    ],
  },
  {
    category: "model-gap",
    reason: "Efekt obowiązuje w konkretnym typie ataku rywala albo zastępuje używaną w nim pulę obronną. Ogólny efekt stat nie zna tego warunku i zmienia pulę także poza właściwym uderzeniem.",
    hashes: [
      "912cc39462f62c5d4718fef7069054f20ca35f466b3c5a097b18a2ecc403efa4", "0a5d136390da59ee748e85d0b6bfadf97a1e21c3586499b465c8c2a3a33dbe9e",
      "e589bc7c008d93c4ac2c5d4b7fbd310f21bf953bd9186d11d667bdd8ca79fac1", "57794c2b2b140964c58c979b0bb34362f0f9d7ef7bc5d2083dbcbaf4c4ce7656",
      "9e72ae55a3c1bac22141702d77f5112b1ec4f3e5423f68b4ffdc1fc8f4b8c70c", "cc0c7a247b2d8aed442986987463b98c24dc7ef132ad2ec1b7c6ea0952373de6",
      "aa103cc65c0512ab8b45f465d321320ca4b8affcec0519f897c775b0f44e74bc", "d1ac809029a431fe509b690385d04f6e56dfd3a149848ce9c7691303459f4df6",
      "7ca26c7047185971438b32bf79dc009b149fe876718260d650030d0cf02d6a1c", "656bdecfc4bf870b3321290b09e33651a23f1946b9d263e698577b91cc55cb40",
      "30b89a5744566fe16cf85f0e9bad346d88e260a8bac516a69d9c89b85a62fa13",
    ],
  },
  {
    category: "scope-excluded",
    reason: "Reguła dodaje, odczytuje albo zużywa własne znaczniki. Pojedynek nie prowadzi tej nazwanej puli, jej właściciela i przebiegu kolejnych aktywacji.",
    hashes: [
      "f7e9569a169c80e6260a496a87f50bae6297bd53b34e5c9b4f134675292168cf", "6adf5e5988d9e39339d3a03631c3fa85421016a3fcce16d068cc885d012bffb3",
      "03692704d37f09a0fa91e5a0abaadc6604def47268684c464d768c7c13146cba", "c06e64e829dec3a72e5caa07cae0863684ae40d3dec89679363b6bd55bd24ca7",
      "cab29784bd02fc12cd0e5c14d3a56d45861f4a2e4b52df62e577a009c3a867a2", "a21b53031a8dde4eb499f39e25212aa2cdc98dd18f5bdf999a945619c1375fcf",
      "60994004c23201a648bcd5675c7a484d740b349130a387382664f20a01d86b87",
    ],
  },
  {
    category: "model-gap",
    reason: "Zmiana dotyczy widmowej kości jako części krytyka lub tabeli skutków krytycznych. Dostępne premie nie modyfikują takich kości ani tabeli skutków.",
    hashes: [
      "89e25a56fe39c96221a4acd963fa9714572d1dc3ea0560bc2e4aa0b7e2904b3f", "8a6f78cddfe2087839ea9fec7bf31ae7c7b23c0128216f25556184cc957a0a69",
      "11d0d1fc96c51a8934cc99e8f50b415645a1f6d1a6a9514f30c4fad6b294a9f5", "aef294e5a9301a81d6be9bb402d5f15cffa4e005763486f790fc682bcb7d05f5",
      "2126dc44ec32ddacafaff076661a9f779af859da1b16c05def369f9b48d35136", "163fea45078eeeba8ce8ee823a749228529d32edc5170fc7d6c8c2972cf0ef95",
    ],
  },
  {
    category: "model-gap",
    reason: "Po wygranym teście trafiają do ciosu kości broni lub ich echo. ExtraDie dokłada kość obrażeń i nie dziedziczy reguł broni ani echa.",
    hashes: [
      "455f0832765edb988ef7d9cc9cf01f00d680b5f6d4222da7f11320fdd8690cba", "ba1c1d79522d6aa91b1809cf92d175a483d3b14e91eb77ff9397f99ee6bb0d29",
      "2a9f6779a9d692950717cde52a1601611d532be82d24f27d1295abaffc90c9cb", "af9f608e184e5d6cd0fdaf2bf36bb2e7fdc40203624de6b230eb06bc1dadae8e",
      "f9391c8f4614f3a73b98be389ef2998c0bcd62dd98d7c25e6394f8222276c6bf", "5b893b2e369227a0a94df660d9a4d2094172a523ae9dc50a1aae80d4e22d2ac2",
    ],
  },
  {
    category: "model-gap",
    reason: "Przewaga w teście wyznacza rangę kości, której wylosowany wynik trafia do redukcji. Zapis stat od obrony przyjmuje stałą rangę i w wybranych pulach nie odwzoruje takiej wspólnej redukcji.",
    hashes: [
      "1c0341f693c97c5cfe2f22056774e61fe74fc14c23fb0862befd4507b74c48d7",
    ],
  },
  {
    category: "model-gap",
    reason: "Należy dodać punkty redukcji w liczbie równej przewadze. Wielokrotne zastosowanie identycznej premii stat odświeża istniejący efekt zamiast sumować oczka.",
    hashes: [
      "25200b054645c45d3d6ca15db08777bbbfe090a12f2b721c0afdfac17e539612", "02f79a37de2c7655500e7336f8ab1903efedcde8e70b28ce9a82ffb772865d64",
      "0973c244933936b443b9484488680b97d328615accfcff344f09f62260c5ffc4",
    ],
  },
  {
    category: "needs-ruling",
    reason: "Opis oddziela podwojenie kości broni, odjęcie premii do kości i sumaryczne odjęcie redukcji, ale nie identyfikuje jednoznacznie podstaw obu odjęć.",
    hashes: [
      "ea3b7287698365266a04e4bd35c09f4d3032f63540a4e71f88abad06ff58c205",
    ],
  },
  {
    category: "model-gap",
    reason: "Dwie wskazane kości broni mają zostać zastąpione jedną z sumą rang i wartości krytyka ograniczoną limitem rangi. Ogólne efekty nie łączą profili kości.",
    hashes: [
      "252464e854be62679ffa1d6d20b51f97d5a39c55ccca67602f813188aff8000e",
    ],
  },
  {
    category: "model-gap",
    reason: "Pochwycenie uruchamia kolejne testy uwolnienia i utrzymuje odjęcia obrony lub kości przez okres chwytu. Status bez ponawianych testów nie zapewnia tej zależności.",
    hashes: [
      "38174d4ec3df1b3f61afc3a90249c90534cf993add24123172f56f9364a41302", "d9534961443c8802dd27fe2035b1a38bd993b49a1a6402cc7ab810a83fb81b8e",
      "450323154f7c6b04b186d7dcfc2f7a422a7ec4402e005d6b56e0ad2b7911f1d0", "893422cf505d528bd395de373edfc1b4795b5d90b330e680a9f9f85d010f3094",
      "0b5793d5b75eb23fbc742702efc614680a7004ad2f9a9a097330dcf04589c9ad", "6d0ec2ca96812f47cea961fcac5552b9b1774f0f148c28c31568eee0a0fd4ae5",
    ],
  },
  {
    category: "model-gap",
    reason: "Wartość bieżącego Fechtunku lub Fortelu wyznacza rangę rzutu dodawanego do wskazanej obrony. Stała kość stat nie oblicza rangi z cechy.",
    hashes: [
      "a81905aaf07891eddbeb523406436ecc810d1a5ac0c44537fbc4b413be15d146", "d10eb42ffaf3b9b2dd9e883c34583062f7c93c27259dcc6e201791b3f1ba9262",
    ],
  },
  {
    category: "model-gap",
    reason: "Na jeden atak trzeba zastąpić deklarację uzbrojenia używaną przez reguły profilu. Efekty stat nie zmieniają kwalifikacji do walki uzbrojonej.",
    hashes: [
      "cd90fc4d2508c91d2b3b9f81c9864866114d0a3caa0bf08fb2364961ecda99a1",
    ],
  },
  {
    category: "model-gap",
    reason: "Umysł należy dodać do Fortelu lub Fechtunku przy wskazanym zegarze. Efekt stat wymaga konkretnej delty i nie sięga po wartość drugiej cechy do jej wyznaczenia.",
    hashes: [
      "c7a616e09d3e7401493aa09191b2abfd0b42477fbc5f9329960cdd872ca51269", "aab4c8534d1a7f15321f57661048452c2fd363b2180c5ce115c558ef556bcdc0",
    ],
  },
  {
    category: "model-gap",
    reason: "Test Fortelu ma doliczyć połowę Fechtunku, a wynik wyznacza dodatek do jednego ciosu. Pula contested sumuje wybrane pełne składniki i nie liczy ułamkowej wartości składnika.",
    hashes: [
      "92235eff2f903f2dbd2e546aacf82a12b8f88e1d8144c1fbb7230b5055ced552",
    ],
  },
  {
    category: "model-gap",
    reason: "Test oparty na połowie sumy dwóch cech daje kość broni i premię krytyka dopiero od progu przewagi. Ogólny test nie realizuje obu progów i operacji na wybranym ciosie.",
    hashes: [
      "94e0ce0581ab7958368b5a098c53cb697409a5b8a6e0cb7b17b734a4dd2b913c",
    ],
  },
  {
    category: "model-gap",
    reason: "Wymagana jest podmiana wskazanych kości lub wyników w aktualnie rozstrzyganej puli. Ogólne efekty nie mają wyboru kości, zastąpienia wyniku ani odpowiednich momentów.",
    hashes: [
      "6d601b6fb7fbc2d14de69ed6e792d39cf327a78168f7dc0c43c0c6862cebe48b", "ad78046eafb7cb08ff725518b11e21351742c5400db0d1146f97877635eafba3",
      "3ef88170c3e34ec0657826b81f2f226c0c5c499e7a250b600b939a25e4fd019d", "ffd834a9e5d209bc35c3bb2900f3f84f32657b420cb310a00805e93a0acfab84",
      "7c9d5e21c8b020a1f01acac521bd00664c893aa8070d9b00bed17a481d846c57", "5f4ef20d1ea3e0c9b6ffe8b3696289c5f11b77975ea311c75f53b2e8c4f990e7",
      "0b2830d3f1a2e63738f04f6591acf6c5627dfdd0f89abda0bc118002a6119ceb", "ad1f6fb85935d8d32fa1d3c4cc8f254eff533faacb14ece7d7b812039c1794d1",
      "dc1196b98195afa0c6d3f044514dbd618a88de8ab2be81a22eddb9dc620374b3", "4c61bc05aa94edce82667ab97f6ee0a07992a26624891db289ba37402487f068",
    ],
  },
  {
    category: "needs-ruling",
    reason: "Mnożenie dotyczy warstwy opisanych obrażeń. Trzeba ustalić fazę względem redukcji, bariery i zdrowia oraz moment wygaśnięcia, zanim zostanie użyty mnożnik pojedynku.",
    hashes: [
      "dcc1b1faa457855160294bfa44753ccff19e2fae481067e2a6877ee5054ab3d3", "69ca6098bd307606545dc2b76c44605c204c9489995e5f097b5d094d252bcb83",
      "f6b713582641526f6a78e5b1f575c87b8001d6c417f22a421b17cf45444068ce",
    ],
  },
  {
    category: "scope-excluded",
    reason: "Zmiana już ustalonej Inicjatywy po testach ma obalić przeciwnika po przekroczeniu zera. Brakuje sekwencji zmiany miejsca w kolejce z progiem powalenia.",
    hashes: [
      "6ca851f2188fe05de974282446be8cf70ccbeff97921205e5b008a765a8d81e5", "68c29387d1112ec4d633b1aaf19c161eb08544603d5044677ba80044878ff48f",
      "955a070769dc972817a22033e6cc39a341e42798f16dbd97e38f31211cf7bf30", "9c5e425ba70c9579db03c91d026b5918a73ca4a92fa23382bbd23d085da45439",
    ],
  },
  {
    category: "scope-excluded",
    reason: "Zmiana poziomu leczenia dotyczy wyłącznie określonego strzału lub krytyka. Pojedynek nie rozlicza PL i tego typu następstw obrażeń.",
    hashes: [
      "c0463128581b3f6d8c2f5ce3c89078a99540a99e268627651a0473a13fc62719", "bf1dc7b260d3e3feabeb8eebb1b7d575ab49f4394ae9a456b3501c7f96a3da51",
      "df930985553349d1fa4e585afe2ba696e14576df1d8980cac7fb96d1e97bc3f7",
    ],
  },
  {
    category: "model-gap",
    reason: "Wskazane ujemne składowe postawy mają zniknąć na dwie rundy. Wyłączenie postawy usunęłoby też dodatnie składowe.",
    hashes: [
      "bab981b00af707857b6582b68222acfc905f1c2449054d76a5a60efe0bfbaecc",
    ],
  },
  {
    category: "model-gap",
    reason: "Użycie ponawia już rozstrzygnięty rzut Inicjatywy, wraz z rangą określoną przez stopień. Stat nie przerzuca ustalonego wyniku ani nie zmienia kolejki.",
    hashes: [
      "174af36eec4b629ca065ba6e11edc61a40735e97f3e652ac0f6a80b112cdba6f", "77d2ecdbcbca42f6c33e67d251568ad313fbb117ca2a8565f788d3988d0d4e18",
      "f1a7336592db87aa6676d2540d55b28c9184707331f97cf0b4b2bd85893baf67",
    ],
  },
  {
    category: "model-gap",
    reason: "Należy podwoić wyłącznie pulę uników wyliczoną dla aktualnych premii. Brakuje mnożnika jednej warstwy obrony.",
    hashes: [
      "8e698e62b294c33fb7231dcee64507772fb5b6136edbd57bcc57ff60a1b1c938",
    ],
  },
  {
    category: "scope-excluded",
    reason: "Premie krytyka i Inicjatywy zależą od liczby członków stada atakujących ten sam cel. Brakuje uczestników stada i wspólnego celu.",
    hashes: [
      "f420914cb357c7e692e6e31c44d192665b33d06f69b90cfaa5c647a3ebcc4e63", "f18154af45754589383fa1288b03f03d21e0dc698f20464503a387c5547e53ae",
      "0ea191ad47103d04251255f9435ed380263fa5db01660f20341cd018495d29d3",
    ],
  },
  {
    category: "model-gap",
    reason: "Reguła usuwa, zamienia lub przelicza konkretne pule kości z uwzględnieniem kategorii, rąk lub widmowości. Płaska zmiana rangi głównej broni nie wykonuje konwersji.",
    hashes: [
      "469576a3e419b8d2ec9546607a005233f3a2af31b6f18dc8e4c95e2d771109c2", "8ab76e8e1a557b4d09cc9f4b7fdaeaa591c20c58cb1760f3c173063e1399d2ce",
      "b5003b3c2b020a0a637f0e8ad2b6639775af9ad7139d661dfed0ba11dd92823f", "a4587e73d7d2aef66ca1b1b8c60019032edb4767b338905ed5a1c9e9a7c7d7b7",
      "0ca7d76a5e89e2f8c0bb7e4223ef96abeeeb6e9f59b724a6454d5832d5a5e251", "9fdcee66c89e0418df0a9b251fbf9c4b5925e24282ac4aea1a2d6fa12c54d569",
      "41465194d1864e43f3d383e73122594f44c054f2808b04a7a38f2b46019f173e", "4c264ed9135cfbd8c1e0cc8a02364f46ea0f4a7efdd4630a9ae6e2789d991703",
      "b670a9f7b24b267c31756c95636da008214236f3a90469b28fb8e403f13f0366", "6570cb0376ba7a24457ef211972b8edeb4d09a8667d446a9a49ea0857e054685",
      "aa3fc68466e57bb2548b24ba55692cedb3a24ce2338ae37203bdf33131046b1b", "61aec14d3d2d7025caaea41ed9c16fa8058102f485daae0b98001061dfe233be",
      "f76e67ee33793015afc059c087f05673d2d92fa902b943368455feb47aa81dab", "de1aa5d530ec29e09585abbde63226a3ca853fa9f85f981fd99b34fa92fd2d21",
      "e5e7ae9acb34c8132096c41ba5c5f5c1933e4a70484634a9cf6719b909d39cf5", "d592fc6e1e5d1484364db3e979ec7b166f1762f3622f2b70a165bb3dfd5e0ec2",
    ],
  },
  {
    category: "model-gap",
    reason: "Najpierw trzeba poświęcić część ciosu albo cały atak, a przy następnym odpowiednim ataku dodać kość broni. Zapis rollek nie zachowuje tej decyzji i tożsamości przeciwnika.",
    hashes: [
      "38e385ea612cf3d123470c552220b4441374d834598121a6560867f384e0b8ea", "9acac9d528c8aeadaf07976b166b75b89fa7798ade92cd2a74a02e6b8e9157c9",
      "856ee9feeda2fda3d71a27218794e610b3debe2fef4214b133e844eb0f411abc",
    ],
  },
  {
    category: "scope-excluded",
    reason: "Warunki użycia lub trudność zależą od dystansu i klasy ataku. Pojedynek nie wyznacza wymaganej odległości i jej wpływu na ten efekt.",
    hashes: [
      "9b016cfaa261cc3d8a7d2e62f986c28e5491d4d6f35c9af52e2c8c1c983ab718", "a6acfc8608f8453fc9cf03fb57fcfe98646182625525b2d00284a436ba24212c",
      "c968a1bd5b1ca4dd4066ceaf9595520c36694e44276395834c54b59ebd6d7cf0", "f33f2939be3f2c4a5681b6aa23ccb5b6863664741cdd1249caa70b3f766dc5b4",
      "fea4a7db215457c742872a467e735e6ea9a893a7219c58d023ee0eda944c48d7",
    ],
  },
  {
    category: "scope-excluded",
    reason: "Skutek oblicza się względem Poziomu Leczenia albo go zmienia. Model pojedynku tej wartości nie rozlicza jako zasobu i podstawy takiej modyfikacji.",
    hashes: [
      "14ee0ad004d612226a497dee0fdc83eeb4c1efd6b2d9e136ea25ae38336fd059", "1db4ec67e424977b9ab6c8257760e07e7deb8db70281d94b0b60846836eb10ea",
      "2bdd2dd914f73a291d8ecef51d1cccf8be0a6e853362012806816699b14a45c6", "955fdae0ba5e56f8493f7357c8d9117554c8350eaf36ddcefdb9bf6b90acec4a",
      "d140dcf8f402b711aae00acd5913de4f10ad782c5080495549af45d48c9794a6", "9d9291aed0e4e9e361e779b997ea0bfbeb26c12f1bdad4b2168a5cf5c5e1ddb7",
    ],
  },
  {
    category: "model-gap",
    reason: "Reguła usuwa, czasowo przełącza albo współużytkuje postawy na wskazane tury lub ataki. Pojedynek wybiera jedną postawę i ogólne efekty nie wykonują takiej zmiany.",
    hashes: [
      "b112ee4c191035bbb3074d76345b28b3eccb3e5eb1102f341728a11b764e7c30", "3d4b52cb72a5dfcde0d96bed97cf67fc467d693f738e1ebfeca65ba7213cd381",
      "4c526c2fa31e08fe166165987b435b61b4805c39522d9ccca06806de1c637826", "059857916d9ade812985d9afda723e976e6c09b88544d7d5a8fea8890499a45e",
      "3990cee8f36afdd7105039436d1e0f1eb368a41dd00d00200805e516faa21a12", "a9fc07fe1f66fabd7817ed8a759c9ef4c1d1d6f6f430892d55961d947daa1125",
      "f92df27d7ef93bc00ddb3cd07d22883ae20825695a4fb4943b71e3b24295ee12", "96319c90ce1bc5b8b8074307874cec804ded81d5ffc8a6017930b06dffc2444f",
      "463117aa7f5c16befa02a00f5c606314806264494625151a9b5468646821d30f",
    ],
  },
  {
    category: "model-gap",
    reason: "Umysł ma wzmacniać wskazany test sporny wymuszony przez przeciwnika. Ogólny efekt nie przechwytuje deklaracji takiego testu i nie dodaje dynamicznej cechy.",
    hashes: [
      "d02163cab94d0d043503444ec913935cca310e81fdd9198e24d0d56ca59eba34", "7849f18a9a552ac507f933b369b36cedaaf38a1dc9634e819d6b1a31e60329ad",
      "6ac037f8aa77b899fe4b31a090919e2b3c806fe71d57270fab8d0753451be55f",
    ],
  },
  {
    category: "model-gap",
    reason: "Manewr zmienia krytyczne pudło, wymusza krytyk albo zamienia jedno w drugie. Stat krytyka rozciąga zakres trafień i nie rozlicza tych przejść.",
    hashes: [
      "028f5a64e4c14eb3e1191969b4c5e8c08c973e0ff4fa0cb4d2b64f96f82383be", "cc6d0e9f6c0e4de8965ba2fb937f73d7edbc6d8ad61b38be42752e5aa5369c19",
      "fd3eef84e4b4f16440764d6973d9352b9d1e40c1add40cbe2dcaed3481ab56ce", "d6dbd9d28abe3b743e57a08618a9970f6b9c089d934a67ee1ff9e9f420445a21",
      "b77cf880b0bc6f2fb3cb823ed0295f1923b5f5a785655707d0abb0467afb2943", "d5ccee80eaa9a3e378b7cda3fcf0fb6b25ae9d137b0c92c8f37653c37049ee73",
      "e8fc3347958fb86683cb532988dfe52cbac22a101ab08d52303ea6fabea1c128", "b5ba7df1ec86752a5ffd3128ec7aeb9af811e0497408c171e3b814707ecf8271",
      "3e1779b666fdc58797704652daf9129509fc05128f16ad605654c990e098b162",
    ],
  },
  {
    category: "model-gap",
    reason: "Wygrany test kwalifikuje cios, zaś dopiero obrażenia zdrowia ustalają czas krwawienia z ograniczeniem rangi. Status ze stałą długością i aktywacją przy deklaracji pomija obie zależności.",
    hashes: [
      "c452bfe5baa374126a4d4cf3d8fd04636ae6b05da52b62783df1bef474f130f9", "3f9afa23076b601211b67921d69526ae43c1678ff25de09e19f3a973b1b1724b",
      "fe61e92a03867fcc31760f398f4763615632ad618a5262ea755ee0edb99d60bc",
    ],
  },
  {
    category: "model-gap",
    reason: "Do siły krytyka wybranej kości należy dodać jej rangę. Stat zmienia główną broń o stałą liczbę i nie odczytuje wybranej kości.",
    hashes: [
      "3b569d6878fbdd23ba01b0deb199560612ee7ff6005e8501a5f8f64b1f9e1123",
    ],
  },
  {
    category: "model-gap",
    reason: "Trzeba zachować faktyczne obrażenia krytyczne i przenieść je do następnego ataku. Efekt roll nie odkłada tej wartości rozstrzygniętego rzutu.",
    hashes: [
      "0fa8a9f1fb885c59ef37d49a917f0ff56cd41d4df3c7d956f04f21a106e2b6b3",
    ],
  },
  {
    category: "scope-excluded",
    reason: "Użycie zależy od położenia wobec celu, ruchu albo pozostania za osłoną. Pojedynek nie prowadzi tych wyborów przestrzennych.",
    hashes: [
      "faa87dd86b5befe640282a78467623803c4a7e38adae82932b925eb506ed3c46", "3a28dc67097da22eb1aa80c4339a22f4a5f5d730554a33eb3e1045be29b0c185",
      "a29adce17bc762caab93b2c92bf98cbda6b36b455a0b0aae3429a238b93b113a", "3d725612bbbeaa170c3cfc9865d70578a7310531de1763be3878ae83b30a81e0",
      "fbae5332d11d046ac643fe822b42964936f3cd51002b6ecc6af03aa3c756147b", "8e82fbc2e3b2061e8f9194f773584a302b9f0b166f854be28cd419da9d07304f",
    ],
  },
  {
    category: "needs-ruling",
    reason: "Test Wytrwałości lub Woli wyznacza śmiertelny albo nieuchronny skutek za oczka różnicy. Opis wymaga rozstrzygnięcia strony testu lub fazy stosowania zmienionej kategorii względem jednego ciosu.",
    hashes: [
      "be290b3d89e2ac396de2e084f7f39574f2edd0714b732639c772c6372f5ec451", "559fa6483961366182e74e4729c8039184da1c123c369729bdb851d80a452454",
      "0dfad35c6203bee60fa26d9aac47e9b15525abc9b343ff373570afc90d00296e", "453982d27b04af56bca9639076bd4f055a4f4ba9cf7e32c456bace1e98191b60",
      "847e86884e6de925533138dbfc2338822ea22ecd9844ab93da372a8b226a2586",
    ],
  },
  {
    category: "scope-excluded",
    reason: "Kara ataku to skutek skrócenia faktycznego przeładowania. Pojedynek nie rozlicza stanu przeładowania tej broni.",
    hashes: [
      "f4ed81817c4755368d695cd681df843fc0c8b508112d8c77aacfe05e6f078477", "039a16ffee6f549f1103986bbec7566c4904af470d77609b190e966f7a7fb226",
      "0d8715799e3dbd0100c476515e9d8f89f53b614c4fb0de401af4c2923b3081de",
    ],
  },
  {
    category: "model-gap",
    reason: "Reakcja zamienia rodzaje dwóch wybranych kości po rzucie przeciwnika. Ogólna reakcja działa przed rzutem i nie zna wybranej pary.",
    hashes: [
      "0caea6ae0369d192f314f7f76cee5860f3a92fd63aa3aaf4fa069d3f82b6e6cc",
    ],
  },
  {
    category: "model-gap",
    reason: "Odporność ma dostać aktualny zakres krytyka z właściwego profilu ciosu. Efekty stat nie pobierają zakresu krytyka jako źródła delty.",
    hashes: [
      "76dc173797df93f9c031af234b6c42a240325f8c4211843a1c78b9b88658b347",
    ],
  },
  {
    category: "scope-excluded",
    reason: "Wynik testu modyfikuje cios lub wybraną kość i może dodatkowo przewrócić przeciwnika po spełnieniu właściwego kryterium. Ogólne efekty nie pokrywają pełnego powalenia i dodatkowego warunku.",
    hashes: [
      "c476af8d124f7c6fefdcb39d108c9757eff1780c5df269bf1531fd55819e1bdb", "3e938f557669026d81fcbf6c4dad3a67fa3a3b4d164242e9dbe25b796f68b160",
      "2b3aca760bd2fa25a5411b5b5b66581351a7e60171480c7ca87fc6755596709f", "3aa6d5c105e0100f1d31e3c448ff98eadd3579c4420432b5a466e2d226c105d1",
      "28490f4373731021e474ef0cc66a3e6e98c1694dc231cf6d76d404bb2025eb5c", "71def0ae1d125e19796a92d74da34058be7b1eeee05e624f7d250a46616058d3",
    ],
  },
  {
    category: "model-gap",
    reason: "Zamieniane lub zerowane są wartości szansy i siły krytyka wybranego profilu. Dostępne są zmiany stałe, bez przenoszenia bieżącej wartości między polami.",
    hashes: [
      "ebd1977e96a5c754e78e1212a0e11707e7e2c7f4e8e24e13c4d7293339727739", "35f536ba0aa3b7d7475e3a27eadcdc0973e8105d3fa46251acb94f523e793598",
      "654d6be9a835beb01955467099852b387dfd5c53f2e799afa72197ddfdf0e174", "4a4ebd6ffc0f3fec2c6bb2ea31616505b341881a1ae74dacfad1e312d3952f1d",
      "c9b72d9194db25c2c622eab3c34be177ce7389e1476ebaac377d3c5801f7797f", "509f7a730b7e344663a29fa85a7ab5fafe05b3ef6f69cbdd0d7633d1149efdc0",
    ],
  },
  {
    category: "model-gap",
    reason: "Premia odnawia tylko część puli, która faktycznie wydała punkty na bieżący cios. Zwykła zmiana statystyki nie odtwarza źródła wydatku ani jego czasu.",
    hashes: [
      "8057f926e711b333fa8c741f6c172fa626be8206a12580a5aa2663bf903fadd3", "f654dfa8e5994f26d2c6b69ff1720f6b01f81b7caf79e3b5ad428f5b947a8747",
      "e9530f1b6f880fa9f4506cd4a6d7790dac04f4c7631ea27686a9f3e990aab8cd",
    ],
  },
  {
    category: "model-gap",
    reason: "Przepis dodaje do tego samego ciosu widmowe kości, z własnymi rangami, dodatkami lub typem. Roll nie przechowuje pełnej specyfikacji tych kości.",
    hashes: [
      "f983699014e338ca5be2e295886cb0b38625d41a16e9f174bf28e67411f5db34", "c09f243f5e787741895cef20037fe89ed438157b5438bcf073deb28b504d0da9",
      "07a0cbd825652d1b020453fc31f728a336875a8b33470af26c096b73a047173d", "a897ec34397e5db6d9c7bb0a7238bc4c13c14c20fdf55e7f10afee69e81e2503",
    ],
  },
  {
    category: "model-gap",
    reason: "Wynik testu trafienia dystansowego wyznacza bonus rozstrzyganego dopiero strzału. Efekt manewru przy deklaracji nie otrzymuje przewagi z tego testu.",
    hashes: [
      "ab92759c3f52c0d5f35d5dc767616caee7d3dbbc8a06c3addf06506151fffa3c", "f616cf902ea1bb282e0acea09b07824427982e87307ffa156db5d98ab44b0a94",
      "fa20008e2b9ff4a99ca519d982a966fe9975ec008cd5cb202faa772bb0c9c178", "8233eb0ca798461b233fe404b8ea6cd179186c98f89d50c430bc4238eae0322d",
    ],
  },
  {
    category: "scope-excluded",
    reason: "Reguła należy do profilu jeździeckiego. Sam stat albo kolejna kość nie odtwarza jazdy, a użycie nie może otrzymać ogólnej dostępności pieszo.",
    hashes: [
      "93c6dd065d4857547051f7a71d440d31685a2f95bfd7fe4255bdf5743819db76", "02730c5ec3b6d9cbaf7a8fd413fa4d9f0303e776ac12ea7c6ab34276e786cadc",
      "3e42766134b4b34cc5d73dc922d7ef862458bfd7cf196d59575337425780cd9d", "af0748a9e408246b609d3e04d224d5014bed828a2359940839ce5b31bafb1992",
      "d5ea7ae8d601df34fc215b5c7a201611fbff13f91dc249fadfd4ee7a2feb4346", "ab6f0cfc027b00058c183a0bb0fb1cd9c00e2d7687f277115319c5bc68ea2819",
      "96957a101aaff6d67c3bf47a355a8bead53cadd890d3ae6da6afaa7aa42884fd",
    ],
  },
  {
    category: "scope-excluded",
    reason: "Trudność wynika z liczby znaczników choroby, a kary do Siły i Zręczności zależą od oczek straty. Brakuje właściwego zasobu znaczników i powiązanej trudności.",
    hashes: [
      "333876d19550221b05453cef2a13ccacbeecb1070ba11a2aead21b25a8225417",
    ],
  },
  {
    category: "model-gap",
    reason: "Po przegranym Refleksie ten sam efekt trzeba ponownie sprawdzić Inicjatywą z odpowiednią karą, po czym dopiero rozstrzygnąć porażkę. Ogólny test nie zastępuje wyniku w tym oknie.",
    hashes: [
      "094b05a037841b83272b8cb69b04be357e7981044578a508295600999d865ddd", "5bad912e961616a31bf5f512a62b082c4c27b1e418ab6f5b2ee0141ae983db4a",
      "ef4ccdf37a1812faf48d4807ed19eabfe9135a599b2460883200961767f1cba6", "f3958d3cab2ea6036853c8c5e4d05f57d201878f25d0ad6f18e6655a17c4cfa9",
      "90424fb1ea0e26a5ebd3ccedb25f08a8c2901877a6f5d96222038e30a7a555d3", "cbd5399a9db7dd167b7eb7287bee58a7deea99fa134573a8d8fbe2c8d6f2a97d",
    ],
  },
  {
    category: "model-gap",
    reason: "Bieżący bonus do ciosu i kara w następnej turze muszą mieć identyczną wartość wyprowadzoną z Siły. Zapis nie utrwala wartości do późniejszego rozliczenia.",
    hashes: [
      "e00a4e97a11fe091307b064c123a69353c246b6a92cdd4061188cbe71ebd0812",
    ],
  },
  {
    category: "needs-ruling",
    reason: "Wytrwałość ustala bonus do ciosu, ale opis nie identyfikuje jednoznacznie, czy połowa kary dotyczy tej samej wartości i czy odejmuje się ją od własnej redukcji.",
    hashes: [
      "7e070a000cb6aeefc97bc8d3fb8f8ae8803f5fff293ecba8680403ed2bed00bb",
    ],
  },
  {
    category: "model-gap",
    reason: "Wygrany test Siły z obroną Siłą lub Zręcznością zamienia przewagę na płaski dodatek do jednego ciosu właściwego profilu. Zagnieżdżony roll nie ma bramki wybranego uzbrojenia i typu ataku.",
    hashes: [
      "423a36adbb207eeb5d858daa44dc55f2883250f93b0e304f5e208323a170212a", "f9bd5fc005ce127fabe314e7a5557e3c714c700694d3d6e3e47acc75faf016f5",
      "9e52e18604ee908343b7eaf1498412478639f8f8ce9d038d32e364913a881c1e", "32170238cbe9e9938a7f3753ca3aa86d185af7e28c167f4dafe273f74916ecc4",
      "936056684ba53c5d01130ddb59fdeb9e382bcc5f91697e5efdeaf397d1c0dbd6",
    ],
  },
  {
    category: "model-gap",
    reason: "W następnym ataku przeciwnik ma obowiązkowo wybrać właściwy manewr, a przy braku wykonać zastępczy test z dwiema gałęziami wyniku. Ogólna blokada akcji nie steruje takim wyborem.",
    hashes: [
      "0f502ca79cd15ae0cf6170e3044b68982bf55f9685b29b44c8913d1f648be72a", "0f04e2cd2e31cd3e21304b8754b94dc037f172308684d70523f00b5187613b41",
      "fb450c4e304849748949d05ca893b06b3c95d725de21165096344fe825f0ba4d", "02b301c43aa69080781aa1b7e5319c8afb6f9ede3633d056eac3efdf7c6fac8d",
      "51bf13188b7d83e28c307013c30d6a1ae651b2f8344596d939b7d9facc03de20", "3b7ec2db3a6f5033496416298a03a5ea28936be477de1fc1144fb67a5f42b61d",
    ],
  },
  {
    category: "model-gap",
    reason: "Zmiana rangi dotyczy wskazanych kości, rąk albo porównania z inną pulą. Stat diceGrade zmienia tylko główną broń i nie odwzoruje tych odrębnych operacji.",
    hashes: [
      "8282fc332f12983a5098d6d46e2480a382c9179d9f08c1e5d0559e17cc124449", "d743bf645b2175b7236c0c0bce65ca1bb16c4823bc9b3b1bd9c0ff995f180c6a",
      "a232006d5fdd299d3c3548389dd22e8ca1d1c4e979390f5b5e0b806ead60be95", "40367e7223e4988c158d0f39423c9c761e6672f3cfb415c2986c94b826e7a72a",
      "241cda723b00acda18b7b334483aa94b013691621fd3156b59dda2712b14fcdd", "a1eb2dc2a0daf64ab426b659458c158128d5d69fb06649386b4e31197fc0ccff",
      "d3cd5996377b6353ee08c1e1fa4b3061c5f00cfac2a93ef0ab21fa50329093a7", "94008ea20a3a77cb511e82f6456434eecfc332c524d8cb7e64dd68525251dea4",
      "ae201d3346ed2a0287be6793c5713ea0415870dd479df9fb73c13e68dbce26eb", "b76dd94d6a130d0e262b1da9518ffd2d2d73c21d5f5250c494614db9399acf1a",
      "11fb0dd66bacd9234cfc6796eadf508490d3047accb6a236f16a65e81738ea64", "08d85a4e71bba7e6816102da5bb2bda6623f5018453e66a934d8085243353555",
      "bebdf75c47f8d5789f1705981c71b1ece34306a1aab1db8d7583b02401aade9f",
    ],
  },
  {
    category: "scope-excluded",
    reason: "Stan uruchamia testy z narastającym albo malejącym ST oraz kary zależne od kolejnych wyników. Ogólny status pojedynku nie ma tego przebiegu choroby.",
    hashes: [
      "adb6f3e34805a1475bd4988b45e88f3a07f1b24946da95ad5c5bebc16b3b8a69", "3093f49d6a0010eb0658f3ef4ac7cdd55ea02197d684e2e7f70ae726a442b5f8",
      "14fb4054ddc38e5a451245de150925eb75481f77812ed105326281d7ebbf6ebb", "9207c60da9ee234083dd89411d3b4e2a9d31e52204a371ffd9daa2d2e2d9ed75",
      "3982c7f636cf5e11b515bd6c961ca069a9771f437b7c2a27645df5cf8bfb0768", "d33290a61d7729592e438504e017ac7ea0fce5a25614bb66f2d1804275343366",
    ],
  },
  {
    category: "model-gap",
    reason: "Wygrany atak ma pominąć wyłącznie określoną warstwę obrony, która uczestniczyła w teście. Debuff stat osłabiałby pulę poza tym ciosem.",
    hashes: [
      "79402440832f6b351d901b6d5ccec51b6642040b411ad15eb09afbaab6b2d25f", "801569be652a80de339590ec8db80bef73370c2a58df4e1bed5cbf90984b3137",
      "5f51346d3a9b58d80af5390caf8a71ba131db948caba049b58109df361b19fe0", "15310793c8ce0bcca18dbc18769fab85cc51ef789667ec136de11c8aa8d46c3f",
    ],
  },
  {
    category: "model-gap",
    reason: "Pula uników zależy od aktualnej Zręczności lub Odporności i własnego zegara. Stały stat nie odczytuje tej wartości, a powielanie identycznych premii odświeża zamiast dodawać.",
    hashes: [
      "710f9fe4fb74ed69ca4786ad207d5df3b50f009c9cebe39910072a98b5882d72", "7cf723cfad83c9e6eaef9df9193d3f2f27ee0f21f938c56a0e26928f9eb6bc51",
      "156e89045cdfab75114fa0764ae923f12049558998284b9d536e5778fab4e780",
    ],
  },
  {
    category: "model-gap",
    reason: "Po wygranym teście Fortelu cios wręcz otrzymuje zwykłe k4 z karą jeden. Zagnieżdżony roll nie wymusza wręcz przed deklaracją; zastąpienie go damage tworzy osobny cios.",
    hashes: [
      "34b81043ae9a867800f64751c434d9d04d3abea15b70ead5c2c972b11d088458",
    ],
  },
  {
    category: "model-gap",
    reason: "Wielkość premii kolejnego ataku lub rundy wynika z faktycznie zapisanych obrażeń zdrowia. Ogólny efekt nie przechowuje tej historii i nie odracza tak wyliczonego wyniku.",
    hashes: [
      "86a11203606d6ab1df116dc40aab458c713ae5e4ae3edb2c91fc0099f6a9f37c", "4ef16a550e8311a1951534a98a76a36bc8f4793f1e086fcbb9e2e22c2bba730a",
      "7f624e90e9e1bbd586b480fd124d43e13ccd7c6c1804310d76316287b47bfec3",
    ],
  },
  {
    category: "model-gap",
    reason: "Premia tego ciosu jest sprzężona z karą redukcji zużywaną na najbliższy atak przeciwnika. Debuff czasowy mógłby objąć kilka źródeł lub wygasnąć przed tym atakiem.",
    hashes: [
      "18c8d7305970e797e31ea44253eaa01f2b3db3a33c4d3fa9dc8b125f6341db91", "cff1d9d3b9d078e85708459a45289e7496f432f1e2796e9c6e2f6f1372aadcca",
      "d3d9f6a48c8efef00f0b7cc4982f7566b38c25f726b04bc4a865a567de9e918d",
    ],
  },
  {
    category: "scope-excluded",
    reason: "Trzeba wskazać sojusznika, sąsiada albo drugiego przeciwnika i niezależnie rozliczyć efekty na uczestnikach. Pojedynek ma jednego rywala i nie prowadzi sąsiedztwa.",
    hashes: [
      "ddbad92f02a659e263b093284cf04def2b8a9dbe383debabf9c8d0d6188be0f8", "b04c5b55b659d22f2c1f94ac444cb96690f96bc94a537fdcfaa5dd7824b58b44",
      "390e90a755c6f9eb14c2fc5cea8b1a48fbfbaca090d690f2256e1d763a768f86", "864236ef8d635c30f1b38741321159d63e35b25f51c2c44bf3dea34c6f6c0869",
      "3d53ee2b3423bf31bde8f165b99c5aa3f7b06eaa83449f3a8de8f2867c5fb06f", "89d558732f417a295c31e39bf7733f4852c0a9489ebb883d251583db4777544b",
      "b8c66c900f13acb55f684c624d0f4094677d109b4b4102a338eb867f4a4637d1", "4b88977080ff92f8f71b02770092e311aac1315a8a9af216ce75b0b5177807fe",
      "4aa31f84f205da8ce9bf5fc357082637b76a970d673e8d6285e4588f7f7ef671", "445916e4475c6886cba8e699017a4837a92146410501b688b27c1ae51fa944a1",
      "048b3c7fd6be397b6c2b6de1ec9886dee5dc4da315402cd6f3176a9a5c9f7b7c", "c10205959cda781d2482a06ee21223b982ceeb087f2ecceb71a6b35306248532",
    ],
  },
  {
    category: "model-gap",
    reason: "Skutek ma odwołać deklarowany manewr przeciwnika albo zablokować jego określoną grupę w odpowiednim oknie. ForbidTag działa na używającego i nie unieważnia wybranego manewru rywala.",
    hashes: [
      "f026fe6603ede04196f743c9b91c61fae5ec2a87faa68de8ced0e95310f1a460", "764ee6637a77dfddbb08c7f58ec4df602571b0bd2d361185f80c548da08b9bb0",
      "894ba0995c6a91a0d3143bc94f4a734b402555a7c2e17c799413a217ded27c1f", "e20ba4f9a57188fdaab283fee451c9b754c56e2001ae593a87ff7ae0f767275e",
      "8c773f210ed914405ef3cb268b0aeba98ffeaf383a84f36812daa23baa02c443",
    ],
  },
  {
    category: "model-gap",
    reason: "Wynik ma pochodzić z rozliczenia nazwanego Okazyjnego Ataku lub Ciosu. Ogólny stat i roll nie odczytują wyniku innej reguły ani jego okna.",
    hashes: [
      "5ec86600fbc1ae57080c4bb420c4a9325eb01d3e62c4a43e62bfa1fae38a8528", "fc50ac8274a5b7388aad0649b9fe70e2976dae8fad64dcfc36c4527b8768ea25",
      "109864ce2c47cbb621dda16c25896d53319ebea3dfc8f1b47ae5eed071aeb107", "36350e638beacf86c994f155550b88c215cd084d1f17bd4af8eb321407bc05e4",
    ],
  },
  {
    category: "model-gap",
    reason: "Kara po wygranym teście dotyczy wszystkich testów rywala przez podaną liczbę jego tur. Stat zmienia poszczególne cechy i nie daje globalnej kary tylko do testów.",
    hashes: [
      "e8b5f314c0a04c3ad6895a1679a5ffd22773ecb5c4518389fd300fd92afa977e", "0a906c0be309b01f2a3b5596c130171bf800abbefba4cb0913a9e8c5fadaf719",
      "28bf9cec72a77f400f8742fe9467a43a3d62c908762900f0275da93d51c31c96",
    ],
  },
  {
    category: "scope-excluded",
    reason: "Wygrana odczytuje i zwiększa nazwane znaczniki Ort oraz zasila tym pierwszy cios. Pojedynek nie prowadzi puli Ort i jej zużycia.",
    hashes: [
      "7a14353ad4a6b675b5e3108976a51fefd39c8fc2fe610f1060ff2c1c9aa2b3a5", "2b8e30a39446895b14f1ce6fa438dcc1d31aec0998cfd30ab5ecc6f89b080637",
      "8dc6bb90c765aa177ce9652ff44614c67314baf9d4c9c4bb7b1fc8fc55fceb94",
    ],
  },
  {
    category: "scope-excluded",
    reason: "Reguła dotyczy ustawienia albo liczby kilku przeciwników w tym samym starciu. Pojedynek nie wyznacza stron otoczenia, linii ataku i przekazania obrony między wrogami.",
    hashes: [
      "31e872d96c3977f3d405b004f4eaa78c9ca65029792ef5bf0a8d7393be10f0bf", "24f384082b25f37b7e4b069a9095e1da001a25ca1fdf054179ac2dea87f6683d",
      "e9a2f552fbd758f691e3f3af4b6b33a5e6ee3efcf20d11c88ab28260f52b9d69", "9096b572856ed0a928ed3a35ee61615b8efc0b9c309ace45d3e45fa3c0066697",
    ],
  },
  {
    category: "model-gap",
    reason: "Manewr różnicuje zwykłą Odporność i ochronę przed samym krytykiem. Stat resistance zmniejsza oba źródła, a critDisabled całkowicie zapobiega krytykom.",
    hashes: [
      "721dd5a8f4244a0ec4f26d420d3db74ee4fe1910c979829651ad0c63ee004d0a", "8422e5ac187dbac4bd3e9417131ff09a3515ab97c26eb114a4b8585bc18e6bb4",
      "2687372ab8452d140975acd83e03fa13ab6986bfb0b8cdeecfa109bf367e6a5b",
    ],
  },
  {
    category: "model-gap",
    reason: "Próg testu zależy od surowych obrażeń wybranego przeciwnika i musi w odpowiednim oknie przekazać parowanie do obrony albo następnego ciosu. Ogólny test ma stałe ST i nie odczytuje tej wartości trafienia.",
    hashes: [
      "c84e05566fd96adec18b07c913459bf28590dc95c111644bce723a6609c9bb03", "6cfea16eb315a364aa96b8ceaf39a2f9afd7044bcf82306f8a04b8033cfac74a",
    ],
  },
  {
    category: "model-gap",
    reason: "Przewaga karze tylko następny prowokowany test określonego przeciwnika i przepada po wskazanym czasie. Efekt stat zmieniłby wszystkie jego testy lub całą cechę.",
    hashes: [
      "1e634db7421603d4b6a3dc090481eda5319fcfa07382073cc50dcef2cd2edf62", "4000977148b9c17eb472a9d54280a6db3a890eb838ee1242da49c654207507f8",
    ],
  },
  {
    category: "model-gap",
    reason: "Siła krytyka staje się rangą kości broni, a wynik krytyczny zmienia typ kolejnej kości. Dostępny efekt nie konwertuje pól i nie zmienia kolejnej kości w trakcie rzutu.",
    hashes: [
      "caf471e6ebe5dffc196137da45b875d32edc5876824243dbe89e35ee19f6aa86",
    ],
  },
  {
    category: "model-gap",
    reason: "Zmiana dotyczy redukcji kości albo premii na każdą kość przed usuwaniem kości. Płaski dodatek do całego ciosu nie zmieni wartości użytych w tym etapie.",
    hashes: [
      "805b4881e9311a15a0fcc226399e2fba7a32c54dbce516f066ba5d8aa1dbc159", "3450ce3cb73c60536e4a5bf5f33127a86763de08fb388a3aeb34ee11c5512070",
      "12324815f601cb45abd909a3d4fd693041215cbf97cee2392bd3023929c8b279", "ac89fd0b11f1a846d024f79f1b200cba284ea361f2ea4228becf3bff139956cb",
      "6ffc40e6540fa37c8f2fd4b08261515f2bf4522200707c0c5f15824dcd88d49f", "7a6dcecf44359282ee2a345d0341139ffca58a6bad7bef4daf430e4e337cb782",
      "cfd4703fd7aa0113e8e2aa786dbac4a7641aaa58c6ff8ac03a0d4dd52f927070", "3e64e3059e77db37bfa3533dd6dd0e97b7b367ba1fcfda74df7dd7a6a8b6abb5",
    ],
  },
  {
    category: "scope-excluded",
    reason: "Reguła operuje na morale, strachu albo dedykowanym teście Woli przeciw strachowi. Pojedynek nie prowadzi punktów strachu i tych okazji testowych.",
    hashes: [
      "2f277f1ba73cc488ab895b37b8748565c28727a66f695907b5af018497d9768f", "34ae06304bef06405052c35e1bd5370950ef3223d4c589787b60afd69ab87277",
      "3fd435b22042e8e95dbdcef07a8c4d36725c9d781657f46263eaa98fb48edc6c", "f856bca1ec2f6458fe2eea2f1f851c0538d068df157028b0d9e366bd62a150a3",
      "ff6e39a74c907050c8224de30db73a579331e1e4843dd1a8c78580d0e6298b25", "2e194e926f29a778c4b871ee0f228f6da324fd4fed2b3e8c3ae500c00f884d7a",
      "8cdde295dc061a47c4b3da2a8d4b4f84143f435a47deb5bb9e056b147e6d41f9", "c1bf5e428479c3197cae6e1fdd7d4beaccd1accd0da8b6674c6cf400f64c51d9",
      "04b1be178d85171b7d40980d73f8ff4cce924ea8ea7b9b59196e60521f6b3429", "aabcd23408a2cda75078c8c7273d143824c5283a736dc4c225a337501dfc524f",
      "19ac47265e3836c14c70eb3e1d76b933394192fc519e97d786506f9335a8dd4c", "6f49892efb4c45795adac004f8f9bf40349aaab889d3784bf2fe59861038d1b3",
      "b02f4e209c453440ece1d58f6315efffcf3fdb701e08835c1433c6d38714b43b", "e7fd0b7ca9ed37c8db1e90d72c74a5de366622f47fcc6652b1dd9eb8bff7ce75",
      "35009baec8721bd7ab0e1a6c20d6b7e031539dc982ffd9e77e59e45f6fe2e39d",
    ],
  },
  {
    category: "scope-excluded",
    reason: "Dodatek lub anulowanie premii działa tylko podczas szarży albo przeciw szarży. Model nie ustala ruchu i nie deklaruje szarży jako osobnego warunku.",
    hashes: [
      "953e0d8aab991cdc54cbf2f4c1db9b27e88bfc88c2e9550147a98d337ea50ab2", "afa6355a9d02347c4a07dd7fa1736487db998fef7c00696484a05e7f2fd409cb",
      "c18345c0f4692cac4409d0b3105886bd4085c332a624a6caa37073326b8751f1", "89467e154d50e2391ed7b45ad24a8b50023a3e8243b3dca551a25c61dac7b8dc",
      "d4ed43a4b577e3535a3dbba4a6352598deadf82999cbfa62c4a508b161e6bb37", "f379ca4cd5b1df72b35a8582b474196b34fdfb8001ab10a5b3668f5386f03a79",
      "33d8ab88e3cbc02f85c9289442ec4e1e9f208f80df613f5e94b37d0cb70170bf",
    ],
  },
  {
    category: "model-gap",
    reason: "Reguła zmienia liczbę, typ albo kolejność dozwolonych manewrów przy następnym ciosie lub w tej turze. Zegar i ogólny zasób action nie zapisują takich warunków księgi akcji.",
    hashes: [
      "bdd53e3e3d453fe057f11b35cb06b9501b7623c9109c3fbe912a73e3bb9a5ceb", "bb17b8d894abc6f5edf7412d8e436c294ae37714643eccdafaf5457bb5434c1b",
      "02d243849c38d008104f85f83e304a37da90b9c8f4338883c58fee4884e93874", "88e3ad8168f6fc692c30e2188e8a354d07bd2b4d09df84efa94cf314f041502d",
      "5d3675310808e17f9dbf4c24118d8955a0b13e8295761420ef001c94f6bc803f", "7fc55a0c964e07b2172929c6cf8290265d8edf7e2e8b3ad37ffce9e695c3a521",
      "f41ecfea330f1ab2276b0634a29664267d5958e36018b57645f4e599bf3f5944", "3afb2288fe221892282e1b09f78fcbde06874f7e99b79bde66914ac76875ee40",
      "3dd58fcb893419a0a6623e88b290e87fc8e2dcbd235be84f5802e31a4587b1e9",
    ],
  },
  {
    category: "scope-excluded",
    reason: "Premia krytyka zależy od oddania części zasięgu używanej kopii. Pojedynek nie rozlicza zasięgu pojedynczej kości broni.",
    hashes: [
      "0317afeb6ecd78f52922f066fa43207b6d17129e4e1dba4a5e37b5d439ae48d9",
    ],
  },
  {
    category: "model-gap",
    reason: "Test dodaje widmowe kości do jednego ciosu z rangą lub powtórzeniami wskazanymi w opisie. Ogólny roll nie oferuje widmowych kości ani ich zachowania przy Niewrażliwości.",
    hashes: [
      "a80f6a76f5ffba39d1295516edc0de0e028f4b98b1b94edb3e09b7bcea8b6d47", "8bd0e5252a76d514c5d3750a95dff46f9f48fdf067c54e70f7fb1fdfa4c2cb06",
      "d3ad9149d5c822a241c0643eef81e4be1b22b9838cb6a70b067136eed604869c", "c5a31facef477fdde43be094332cc6b33bfccbacb31218269a8238e0a6cc1242",
      "6464b7ecf13fbae23d4b149f013ad5aeebbe12f3d18ebbeab499ff3562a72a52", "e8ba2bac5146c0d3beefdf4fa6d12323d837fdd273cfdeb8db7532a97e3e9222",
    ],
  },
  {
    category: "model-gap",
    reason: "Po wygranej nałożenie premii do Fortelu ma zacząć się w następnej turze. Stat działa natychmiast, a opóźnienie postawy nie dotyczy cech.",
    hashes: [
      "0fec64d91e036d891e4c2f2e922814060458f22e0a69c95e12de245e8777af42", "b2267bf72669b6fab7e613f0aae86d4bd645f4604e306cde37391d6359b888cf",
      "887881edde174d2313bb19c7e4d78b2b9f365ba589a41adf1419a0201b588fe8",
    ],
  },
  {
    category: "model-gap",
    reason: "Modyfikacja rangi dotyczy kości obrażeń lub wyłącznie kości widmowych. Stat diceGrade jest modyfikatorem tylko głównej kości broni.",
    hashes: [
      "b1dc0e500beb4e7778e0d436693b31350d52ce245ad8441b01f66d8a238722bb", "9cac5f3b93ec2a619201bc320c751c5be3259bfa1ac2f453ceedc7faf8f98980",
      "91b63088dacdbeabbe672e6d740255eacff138619103444f930ea8f8a7219378", "c90a89b349841eb7a91d9db527812e2576174e4155844f034e845582957f5d73",
      "ed36d78cde83324fdbbe294c97399287afafba8132e6c920634326c77ceead5c", "9d797eb9a6cfab629eb728963665a660d71b60082aa18b74dcb8f4b3f3b4a555",
      "ed1669454622072f128f65590c7371e84ffe49f7961b1a9746801cad57f071c3", "013e9415ba389df9644012c869e6a835fc389db9c15743cf6ec19f0c94045b74",
      "ed069da3f47a937c5f962d122d6caea99145142af07bbe3112caae47f3a43d61", "204501de17b84f6626d39512a9f3d2df3c951d533cc9426df38e367ee18e886b",
    ],
  },
  {
    category: "model-gap",
    reason: "Przeciwnik traci kość broni tylko w najbliższym ataku, po potrzebnym teście lub deklaracji. Niewrażliwość nie gwarantuje wybrania kości broni, a Oszołomienie ma dodatkowe skutki.",
    hashes: [
      "7ccc50d2782ffb8f834d94e8e8353a534966e4fc6b8301e74edd10abe759d251", "08568ceeb14238173347da128cae93a3f72c96f02582cd91983bf7c9773a794f",
      "0e4590d1ddfc40be8dcc683fed610e4ffac424d20e1052a435725605665a47e5",
    ],
  },
  {
    category: "supported",
    reason: "Nieudany Refleks nakłada na cel karę łącznej redukcji oraz karę do każdego trafionego ataku fizycznego do końca bieżącej rundy.",
    mapping: "ashenBreath",
    hashes: [
      "974dbe8256ee9fba9274154f213817f13ffcd56ec55cf67d3cb6ed71cbe1f155", "1ce484fc2d1738b50f6fec64b03c7cd73df7e99b224e038a77cff68e293f0d54",
    ],
  },
  {
    category: "model-gap",
    reason: "Reguła dokłada widmowy rzut do wyników wskazanej lub wszystkich kości broni. Zapis dodatkowej kości nie wiąże go z konkretnymi kośćmi broni.",
    hashes: [
      "d8c9c7fc6fd0f439fe4292b426f82d5b1d0836c88f459d6025fd39e3da5a20d7", "866af97b6402e7653ee1a4d60451fe833dbfd6804164950ae155fd46075f37a4",
    ],
  },
  {
    category: "model-gap",
    reason: "Premia jest przeznaczona do wybranego fizycznego strzału lub jego testu Precyzji. Stat nie ogranicza legalnej deklaracji do wymaganego profilu i może działać także na zaklęcie.",
    hashes: [
      "7a4e0752ff6009078d75967c7a68e1caee51747ee3bf574b131d401c848f5812", "12cc0dd4b708dbf4fd6500c1c09e7a41e3a9f509cff88e1e8e6e7303ec714065",
      "0ede5dcf3d43fa72ad96ee56410a791d3fc3299554966c27f4deea93c62f4604", "39c9ba6ddd9d822bcc3e569baa840d93b6395a056dba4f409521071341b59e01",
    ],
  },
  {
    category: "model-gap",
    reason: "Gracz może powtórzyć cały atak i odjąć od wyniku powtórki 2 pkt obrażeń za każdą kość broni i obrażeń. Wołanie przewagi porównuje pełne rzuty i nie rozlicza tej kary.",
    hashes: [
      "b7d1aa90e510bdb94cc17f97ec0bea55523a17bfd6fd821cf0d82e821fa96bfa",
    ],
  },
  {
    category: "model-gap",
    reason: "ST zależy od liczby wcześniejszych użyć samej Przebrzydłości na wybranym wrogu, a wygrana daje widmowe kości. Zapis testu nie ma tej historii ani widmowego dodatku.",
    hashes: [
      "a6d035e7a439b30d71228ee023256162bcd3b388728eb0983926c8f4030744bb",
    ],
  },
  {
    category: "scope-excluded",
    reason: "Efekt zadaje permanentne obrażenia, a wariant promieniowania śledzi dodatkowo kolejne użycia. Standardowe odjęcie HP nie odtwarza permanentnej szkody.",
    hashes: [
      "012fe8e80940062b668916966d663267f9a509675f556baa3d29be7b69772853", "46550271a58a87967de717fae5ec044c323e7d51e4d5026e26fe66dff817c61f",
    ],
  },
  {
    category: "needs-ruling",
    reason: "Opis zmienia rangę bieżących postaw bez podania czasu. Trzeba ustalić początek, długość i zakres: efekt stanceRank zaczyna się w następnej rundzie i dotyczy pojedynczego slotu.",
    hashes: [
      "4adc03187890181deea71fc44a57e5af873bd7a7fd3070b6eaaf548d5f215efd",
    ],
  },
  {
    category: "model-gap",
    reason: "Nagrodą za test jest odkrycie wcześniej ukrytej postawy przeciwnika. Model nie ma stanu wiedzy o postawie i rozpoznawania użytej cechy.",
    hashes: [
      "5b2290fc4c24913c6ab85c201146a5c9dcdc79c72354f1fb5bc38c5b295e0457",
    ],
  },
  {
    category: "model-gap",
    reason: "Warunkowe podwojenie dotyczy wyłącznie obrażeń, które trafiły w zdrowie określonego celu lub spełniły próg zdrowia i kategorię. Ogólny mnożnik nie ogranicza się do tej sytuacji.",
    hashes: [
      "3c26126f1bafd72f6c90cff0d5132ebe6a118532125db145f1f1ae8b5b9019c1", "4901b9aa80fd537cf8457afb62148c166bcae03e27808e5626092d437ad81475",
      "f95bb5a400bd0f2aeaad69c74890c8f9ea34676bf68156a358bff632534ee178", "135c6449d0118752d330cd7394223945a9248912b8c33a679aa2837e63cc40cf",
    ],
  },
  {
    category: "model-gap",
    reason: "Dodatek dotyczy ułamka Siły wyłącznie w ciosie bronią dwuręczną. Ogólny efekt nie sprawdza aktualnego chwytu i nie pobiera tak sklasyfikowanej wartości.",
    hashes: [
      "bc9dc46e2af11b3152bb4872b3d8ef2f9c2e728ec8ae60ce72b5024436658253", "70cd4bd740676d633d41f445a86a38da91af140e6a172833368ade62818d37d8",
    ],
  },
  {
    category: "model-gap",
    reason: "Trzeba podnieść samą rangę kości właśnie wykonywanego testu obu stron. Stały stat zmienia wartość cechy, a parametr testu działa tylko podczas testu stworzonego przez efekt.",
    hashes: [
      "b534494f105ae348b4b1b209fb4958949dc6aa0e2cee5aee65e63f7c0550465c",
    ],
  },
  {
    category: "model-gap",
    reason: "Cios dostaje widmową kość wraz z kosztem redukcji lub uników. Zachowanie samej kary albo użycie zwykłej kości zmieniłoby regułę.",
    hashes: [
      "4376c0ea36bf2337fe438c0fe25589d10b624b3f36f65473f62c4dcc3bf5fc17", "085466d46c1a4d0e2c369597ae091254ad93f92132d88f8f3c3ba580546ae83b",
    ],
  },
  {
    category: "model-gap",
    reason: "Pięć oczek przewagi w teście trafienia ma ustawić wynik jednej kości i wyłączyć z niej krytyk. Ogólne efekty nie dostają przewagi z tego testu ani wyboru kości.",
    hashes: [
      "e65ce8cb0bd287b4acbec56e6bf6d59c9c428931dbb78f37eac24d49e74035ea",
    ],
  },
  {
    category: "model-gap",
    reason: "Dodatek do tego ciosu zależy od Inicjatywy lub przewagi Inicjatywy nad konkretnym przeciwnikiem. Efekt roll nie odczytuje aktualnej kolejności po rozstrzygnięciu.",
    hashes: [
      "9493b16ffcb7c3eb4e6d5ca2ed507242ce3ad47aa4c0ffb0a94bf8f46d3b08c0", "482cb677c7cda70a8e7e77071859661edbf6cf6d30620acd29285eabb8de8b35",
    ],
  },
  {
    category: "needs-ruling",
    reason: "Test sporny daje karę do Woli lub Siły przeciwnika. Opis nie mówi, jak długo kara trwa, a powtarzanie identycznych stat w perMargin odświeża je.",
    hashes: [
      "92caa4dc48acbcbef5c938db1a6a4f108d37c2e83388a5732ff2cc8120d8c981", "c97a04f33dcffeaa0b4e4697c7e11b46a4d9c165fa89c926322110c29a822945",
      "9d3c692aa56efd5bd1dfc1e142fc86ef058b912370b172ab5e761c393132f896", "f016a6048e74aacdc81650feaa2ffbf655ade8be0e3c1add73765ddf4374f03d",
      "bf9c3e3acab700ee292c0882b901327f5c861121407b8c508b7a75475b059992", "878cab1859230f4a458ed0ef78ebb8c0de1b6ae2e28ba6ef03a9c21f8278a02b",
    ],
  },
  {
    category: "model-gap",
    reason: "Strzelec wybiera parę widmowej kości z obniżeniem Precyzji. Brakuje widmowego dodatku do ciosu, a wyższe rangi wymagają jeszcze wyboru wariantu.",
    hashes: [
      "54dd94642e31b9f010446af2e530af8412ca79802af54e30979d62b99ecae974", "00f66999a75889787ca1f8839bd0adf21a7b58818097b27561c599cdc6c2f5ec",
      "e2eff871f09929466520d3440bdf3f1519d839178ef28060c166a3537a4f4617",
    ],
  },
  {
    category: "model-gap",
    reason: "Najpierw rzeczywista strata zdrowia musi przekroczyć próg, potem test prowokuje wskazaną odpowiedź i skaluje premię względem tego rywala. Brakuje warunku po trafieniu oraz wymuszenia jego ataku.",
    hashes: [
      "ee1984f965cedba57a2bce128fadc4f48e76301c8586d6bc649edfc8543528fe",
    ],
  },
  {
    category: "model-gap",
    reason: "Manewr zmienia obie pule kości i krytyk, ale równocześnie wydłuża odnowienie konkretnie ofensywnego manewru przeciwnika. Zapis nie zmienia odnowienia innej akcji.",
    hashes: [
      "73cfa3c839c59c5e7f7d3183cabf1e2d62bf2c57155783e7eb46bd81f55a3b71", "ffc1d60260fc598d9ceba3024758bf6360e2f35b683ac6a1bdfc804b25d2fc7b",
      "4eb2588c56bb618e05a7dfad5ef8eb8e151d1a5e4581494a7d56c4887c7f3e25",
    ],
  },
  {
    category: "model-gap",
    reason: "Tylko wybrana zwykła kość obrażeń ma skopiować premię kości broni. Ogólny dodatek do ciosu nie zmienia indywidualnej premii kości.",
    hashes: [
      "79f5157da576e1f45618a51bf0115e6e98d5d3918bc7892080c1b739f1fdee79",
    ],
  },
  {
    category: "needs-ruling",
    reason: "Test zależy od obrażeń w zdrowie i ma wytrącić z postawy. Źródło nie podaje liczby tur wytrącenia ani ustalonej puli Równowagi.",
    hashes: [
      "4903c469f724c4ad164d345409ac933b21b5742026d081ad2eec2585618d3799",
    ],
  },
  {
    category: "model-gap",
    reason: "Wynik próby pomocniczej decyduje o stopniu modyfikacji Precyzji lub wymusza trafienie i wyjątek od redukcji. Chance nie zachowuje wzajemnie wykluczających się wyników jednego rzutu.",
    hashes: [
      "5a5859387bb3a7f3b1522b51373141c42b92c2877e0fcd5138200b8936c5e10f", "d1d7ccac7b80999638a34f0755ecfff1d3624f623245f9fc69c5ec23f26019f3",
    ],
  },
  {
    category: "model-gap",
    reason: "Dodawana jest kość redukcji na zasadach właściwych dla usuwania kości, a nie punkty redukcji obrażeń. Stat reductionBonus dostarcza punkty bez wyboru kości i reguły widmowości.",
    hashes: [
      "d72920baf44e9003a4dc61634504fd3f70c98dac967154a9dd3df55fe48b4830", "bf4bc7e5e57fd90cb8093d7ac1e3a0e4ef84915734c024acd88a6a6dade5a234",
      "76555b2bfc02643455c1fcdc83e48b4a26e43d5bf9101d63777ba34857d886fc", "e3fcf5b61ab79308ad830ab963cd3e48d623768841748c5e772f8cc2a9805c30",
      "1d061b8388d89d8106773be932661c6fae8ea28b2284ef081bdedeca866acb3d", "4206523e6be96bf4379886d22481f7d431cee2a709d6832aee36451deb488dd6",
      "4d4ea368203c03b232f7a250e7c3e80e32b8de700778413c1f936d04324675b3", "c4eb0b0d1a7ad72d1d2dc098967cdade4f3167e90ee4bc5d0121cb3398881775",
    ],
  },
  {
    category: "model-gap",
    reason: "Wygranie obu testów daje redukcję zależną od dwóch cech, ale choć jedna porażka odracza wytrącenie z postawy. Ogólny contested nie realizuje obu gałęzi z tym zegarem.",
    hashes: [
      "491d7868a332a4512e32d36344f88c056db68d873c36de766b6ad2700ca82f7f", "efadf638e2ab1afa967e85293e32961e2d4b68715c4d76babd03d55da884f902",
    ],
  },
  {
    category: "scope-excluded",
    reason: "Reguła zezwala połączyć dwie techniki Harmonii i obciąża zmienionym kosztem jej pulę. Manewr nie posiada tego zasobu ani podwójnej deklaracji.",
    hashes: [
      "84f13f80aea4566500f316a3314415a724f89ebc43866aa462063c9fe8e9e444",
    ],
  },
  {
    category: "needs-ruling",
    reason: "Najpierw zmniejsza się rangę kości broni, a następnie dobiera widmowe kości według porównania, w którym obie strony opisano jako rangę kości broni. Potrzebne jest ustalenie drugiej puli.",
    hashes: [
      "57ccec6c57b4340b587ad2d992680c4a16c95d5d3aadb415d59efdeab2c8b2b7",
    ],
  },
  {
    category: "model-gap",
    reason: "Wygrana zużywa wyłącznie pulę tarczy przeciwnika i wyrywa ją po wyczerpaniu. Efekt stat nie weryfikuje użycia tarczy i nie zmienia deklaracji sprzętu.",
    hashes: [
      "790934f2f0930b39d293c03fba95fa6d03ac54e3a2ca9853effd4b908465852a",
    ],
  },
  {
    category: "scope-excluded",
    reason: "Reguła jadu albo dodatkowego obrażenia wymaga wyniku bieżącego ciosu, kolejnych testów i własnego tempa rozliczeń. Ogólny status nie prowadzi całej tej sekwencji.",
    hashes: [
      "b783e25b94c3b1b2aa35808110965c6c48335773ea73bc0b3eb398ede6f30f88", "8b0c3b86e614c3d4e0c5fbecf32aa8f43cfe33136b72ef6991e41cc50003797c",
      "278b9a5bab150622b470cfabdf792c7e1f0fadf908345b91129106494e98f970", "0d263a39b6a3b04d8dd65f7ae1a5c76c12ac3c1262d9dea4943304244d79cfd5",
      "db4b338709792381da072f21b52b513e576e36761e33e6abe47b2be153ee2736",
    ],
  },
  {
    category: "scope-excluded",
    reason: "Po dwóch testach ma się zmienić PL względem efektu krytycznego i dodać widmowy rzut do ciosu. Model nie rozlicza tego PL i widmowego dodatku.",
    hashes: [
      "c8e514571098bca77e784ed6eac2b7f4fd15f598f8e3c8cde4c2ba93e290d879",
    ],
  },
  {
    category: "model-gap",
    reason: "Premia usuwa kość broni i podnosi rangę kości obrażeń przeciwnika. Osobny stat diceGrade nie zmienia rangi kości obrażeń ani wskazanej do usunięcia kości.",
    hashes: [
      "ecf012eb8d0ae69c64c70cb81275de829758054c51d59796ca2daea0901a78f5",
    ],
  },
  {
    category: "model-gap",
    reason: "Skutek tworzy osobną pulę tymczasowego zdrowia o podanej Sile Zaklęcia. Stat barrier nie tworzy takiej dostępnej puli w trakcie pojedynku.",
    hashes: [
      "b321a3862fc8bcae4100ed969f8a00ea19e387bc46050056f3b3824d998d8548", "18d7b7d984dfbb8335c54c161f95ea39cbd83bc9ba52ca46617ebbbf1643de65",
      "3b957288c3cb90f7acaade05edf6d6cedc0f61ee2381b4cebaf5cad62a004aea",
    ],
  },
  {
    category: "model-gap",
    reason: "Za oczka straty w Refleksie należy zwiększyć równocześnie siłę i szansę krytyka w tym ciosie. Powtarzany stat nadpisuje identyczny efekt i dotyczy tylko broni głównej.",
    hashes: [
      "7d0fab82366d761885b7c10e49175995490583858ffad601f53bd06163c260a6", "ba6e2155ea9fde7a1e68bcddb2e8408ec757278b89a4125e33bc8ae94f144eed",
      "1018a637a268012472b3d524d07c52cc2d1d8ea0117f7ff1d65fc217bd6ac88e",
    ],
  },
  {
    category: "model-gap",
    reason: "Sekwencja trzech tur dokłada inną widmową kość w każdej i przez cały czas blokuje zwykłe manewry. Brakuje tej sekwencji i widmowego modyfikatora ciosu.",
    hashes: [
      "f39ebfa977470f7c67c8d6c4ecfa70eaf67291ecf049f3a388a5ff0e1c58bf1f",
    ],
  },
  {
    category: "model-gap",
    reason: "Przewaga zmienia rangę kości broni w bieżącym ciosie, a próg ośmiu oczek usuwa przeciwnikowi kość w następnej rundzie. Efekt nie łączy rozliczenia tych dwóch zdarzeń.",
    hashes: [
      "e377f2da92f3eca2b122a7641685caa3086aa017be0bc6f9396cd9e986630dae", "bb0e09b3e7931227b993609bc2359a5e51d7340c8df0f3639a331e4c6354cdfc",
      "3391f2a161917ecb1a208fd73ee60cea09dca88ef171a2c9b2edd71c936956d1",
    ],
  },
  {
    category: "model-gap",
    reason: "Po wygranej w teście aktualny Refleks, Fortel lub Fechtunek staje się dodatkiem do pojedynczego ciosu. Płaski roll nie pobiera wartości tej cechy przy rozstrzygnięciu.",
    hashes: [
      "dacad9296d0ac855eba0ce7a28c6cf385f1a7cb63ba809f2b0f507d7fdb49c6c", "3f7c16cc8075aede6b5efdf0160838f50b0320062e82b451d0bf68ebeac9ca60",
      "0cb9433a326a3a2968fc06521a8acd91885c76e3963797ee3172ca209820e3a1",
    ],
  },
  {
    category: "model-gap",
    reason: "Szansa lub siła krytyka określa liczbę albo rozmiar widmowych kości dodatku, czasem równocześnie z blokadą krytyka. Brakuje obu wymaganych źródeł i widmowej kości.",
    hashes: [
      "bd2b375adaeabd8395da5123f5f8a0d0fdc4a7dbf2e83172d59b894e520fd6f0", "2dc000e00f5e70b3e42c825c241f460deb125ab850e741a836de67841f5c404e",
    ],
  },
  {
    category: "model-gap",
    reason: "Po pozytywnym teście Refleksu własna Niewrażliwość może wzrosnąć od tego ataku do końca rundy. Przeciwnik wybiera pulę obronną przed rzutem; ogólny contested zawsze wybiera ją automatycznie.",
    hashes: [
      "193e7f695a1592cccfd3b831ccdb84b8e65ac94a527595ec1e991410349622eb", "06c673f09f6ce6a8c172682499a63e9c1d49a07cc1bc133aa339f978ef1088c2",
    ],
  },
  {
    category: "model-gap",
    reason: "Niższy z dwóch pełnych wyników ma wybrać atakujący przeciwnik. Roll disadvantage działa tylko na następny rzut osoby używającej manewru.",
    hashes: [
      "2b766e28871b49b29f74d780e047ae0254f1b2f466a8d215b6b89cd9c681170a",
    ],
  },
  {
    category: "model-gap",
    reason: "Trzeba na następny atak usunąć kość widmową oraz uzyskać redukcję kości broni. Zwykła Niewrażliwość pomija widmowe kości, a płaska redukcja nie usuwa kości.",
    hashes: [
      "31eaf03253968cdcc9215635f5fb703ac34174196666ade08b8f269589f6f1d3",
    ],
  },
  {
    category: "model-gap",
    reason: "Po wygranym teście gracz wybiera widmową kość, której rzeczywisty wynik należy doliczyć. Efekt deklarowany przed rzutem nie ma wyniku wybranej kości.",
    hashes: [
      "fa86347102b8470a8a650d2f851cd720796fb0409ba8cb413b3a005e18c5b561",
    ],
  },
  {
    category: "model-gap",
    reason: "Liczba lub ranga widmowych kości zależy od faktycznie otrzymanych obrażeń oraz limitu przypisanego do rangi. Roll nie odczytuje tej historii i nie zapisuje widmowych kości.",
    hashes: [
      "9f9af9e13a210cf6b22add7d52c31d0ba0363bdf60749ef84ef0867d2be1e8f6", "cb8f004223dcfd152a224a6b6cc55e375d5a0a7184afb7f7320e9ec0e233b921",
      "aeaf7ea643d284719bb9428c95ce5fe9be49b72507c4095716d3f6030dcfe861", "b777f30005385835fc270e3d65c05abf6d0e7cd47bedb55df923b91b69486307",
    ],
  },
  {
    category: "model-gap",
    reason: "Po wygranym teście redukcja zależy od Spostrzegawczości. Pojedynek nie udostępnia tej cechy jako źródła obliczenia punktów obrony.",
    hashes: [
      "5bbfd7e6430e39bd5f663745e29884b0972270529071ce470faf6fa3b13ebb69",
    ],
  },
  {
    category: "model-gap",
    reason: "Wygrana daje premię tylko każdemu kolejnemu testowi Fortelu przeciw temu samemu wrogowi. Zwykły stat obejmuje całą cechę i nie wiąże jej z wrogiem.",
    hashes: [
      "89b2fefbf4126b4cdc6aad2a44e94ee3514c01ee1ea13818f87ff26f461519f4",
    ],
  },
  {
    category: "model-gap",
    reason: "Wyraźny wyjątek daje dodatkowy atak przy śmierci określonej postaci i usuwa z niego jedną kość broni. Efekty nie wiążą nowego ataku z tym zdarzeniem i innym wykonawcą.",
    hashes: [
      "f1e5b8be69e1c39cad13790b623b9712dc1195702968825d582577fcb967add2",
    ],
  },
  {
    category: "model-gap",
    reason: "Dopiero pomyślny podwójny test strzału daje przerzut kości broni. Ogólny roll nie wykonuje dwóch testów trafienia i nie przydziela przerzutu tej kości.",
    hashes: [
      "eac3ee0fbe05ed4ee14f9e99b0f898029d4fc0e1192f589b22f9c508a525a3cf",
    ],
  },
  {
    category: "model-gap",
    reason: "Wygrana testu z Fechtunkiem oraz wybraną z dwóch cech ma usunąć kość broni w następnym ataku przeciwnika. Nie ma jednorazowego efektu utraty wyłącznie kości broni.",
    hashes: [
      "c6c39ea1e833a51df3d6076a2b8d8a80e21020590dce9c20ec5b29ee4ff969a9", "9d7fccf22562482186427dbf12aebc122b4223159f65829ead47278d25e4a45d",
      "753169629f49e972ae2b53f8429f69620d1a316ff56a173fca25b3eb6fb0d019",
    ],
  },
  {
    category: "model-gap",
    reason: "Najmniejsza zwykła kość obrażeń przechodzi do siły krytyka, czasem z nową rangą, i pozostaje chroniona przed konwersją w kość broni. Ogólny stat ani roll nie zachowuje tej tożsamości kości.",
    hashes: [
      "868c759745762280e748c8f078c6f96720cf8a048ecfa109913b99a6dd36696a", "610d30114d650a15b48a25b6ab1f4b6078d8637b8be77ab259e462ef55671674",
      "a8181ceb1406f78251761b0ab8f4d9223cbc3934d7db606283491695238c72de",
    ],
  },
  {
    category: "model-gap",
    reason: "Zakup usunięcia kości ma wydać dostępną redukcję; jeden wariant liczy koszt z aktualnej puli własnych kości. Stat nie sprawdza realnie dostępnego kosztu ani konwersji w usunięcie kości.",
    hashes: [
      "8eafdd46861d9b4ba2ae7be27cb29f7f567b9fc5d4c4cb9ccc78642116a8a629", "7df8644ff3423ed1e4a3dca4f106aad0ec093c0113f41cafd28c951055920bad",
    ],
  },
  {
    category: "model-gap",
    reason: "Test Fortelu ma zależnie od strony przewagi zasilić redukcję tarczy lub odebrać punkty. Contested obsługuje skutki wygranej, bez drugiej gałęzi zużycia puli tarczy.",
    hashes: [
      "30a677e29ca73998ee4bcfa7529b26ce412aed258bbdfc1dab153f025e478b7c",
    ],
  },
  {
    category: "model-gap",
    reason: "Dwie osobne wygrane mają dodać widmową kość broni. Dostępny roll nie tworzy widmowej kości broni w aktualnym ciosie.",
    hashes: [
      "a926ebed630d18d5e1da40dbc75741ac7b99dc0abbb6c28956d1b4efc9e69c6a",
    ],
  },
  {
    category: "model-gap",
    reason: "ST testu jest sumą stałej i cech obrońcy, a nadwyżka daje dodatek bieżącego ciosu. Ogólny save ma stałe ST i skaluje porażkę testującego.",
    hashes: [
      "efac73377b43f9db174bb0dc13db07890be9c1b83a57b64444ac57e419300148",
    ],
  },
  {
    category: "model-gap",
    reason: "Premia ciosu ma trwać również w kolejnych atakach, lecz wyłącznie przeciw ustalonemu sprawcy obrażeń po redukcji. Ogólny stat nie przechowuje tej osoby i takiego wyzwalacza.",
    hashes: [
      "e4e02d0a38b8ec9a5149b07339163bfa9811d86686ea92cf90c3adc45619b8bb", "4b007fb72094f76baa37ff6c12fe3ed99716e650e4fc8dcb19cc56095d4c0848",
      "6e5a19acfc246dce5c4f7a73e2a737db76e401b78fe1fc2a8a3e50d490845eb1", "48a54e88a0258560f42e7e8239750230c4cc317965e8e0a5dc1c2fc9cfae3814",
    ],
  },
  {
    category: "needs-ruling",
    reason: "Siła ustala liczbę rund premii. Trzeba ustalić bazę i moment odczytania Siły; dostępny stat zapisuje tylko stałą długość.",
    hashes: [
      "4cda10eabbeb17aba7de7cc0cbb3358e767d27c1c5298dcf1f05738a9e757128",
    ],
  },
  {
    category: "supported",
    reason: "Cztery punkty do puli uników działają od ataku, przy którym użyto reakcji, przez dwie rundy liczone od bieżącej.",
    mapping: "basiliskSenses",
    hashes: [
      "79f14705f9b4436b9fff28b05ea1e7ca09dc72259c2e351793c2d5c9f2cd46a7",
    ],
  },
  {
    category: "needs-ruling",
    reason: "Zapis „zdrowia / wytrwałości” nie wskazuje wyboru ani tego, czy zmienia maksimum HP, bieżące HP, czy cechę. Żaden z tych efektów nie może zostać wybrany bez doprecyzowania.",
    hashes: [
      "d72c69794c2957d573c3e6d4acf5e4c64f1efb62313af568ccbdb777039b17bc",
    ],
  },
  {
    category: "model-gap",
    reason: "Wynik testu wybiera różne wartości cech i beneficjentów albo zastępuje siłę krytyka tylko w tym ciosie. Ogólny contested nie przekazuje wybranej wartości i nie realizuje obu stron wyniku.",
    hashes: [
      "ecd40aee661c58eea6d7d0ad4b32978aca14463ed0b4464438f1677aca17d4b8", "bf3c9a575c7e74b80a2257c60adb2cc1f02f72ce6d32ec7c299e505045f9cc70",
    ],
  },
  {
    category: "model-gap",
    reason: "Dwie wygrane mają dodać osobną premię na każdą kość broni. Jeden płaski dodatek nie odpowiada etapowi i liczbie kości.",
    hashes: [
      "2fc79634c6a826b2260d76d5844830193f85d9e2de00777ce0d7dc39c36d5a3b",
    ],
  },
  {
    category: "model-gap",
    reason: "Pierwszy test dodaje widmową k10 do ciosu. Drugi test dopiero po stracie zdrowia dodaje widmowe k10 za oczko straty. Efekty nie mają takiego wyzwalacza dla kolejnej fazy tego ciosu ani widmowych kości.",
    hashes: [
      "aa1facc769ae4e2a3c8babf59bc95d24d7c8c0e1939b47a6e95e87ccf9bacf4e",
    ],
  },
];
