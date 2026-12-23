// Sorts shopping list items into store sections by their Swedish name. The category
// is worked out when the list is shown, so it also covers items added by hand and
// lists made before categories existed.
//
// Swedish compounds end with the main word ("kycklingbuljong" is a buljong), so a
// keyword matches at the end of a word, the last matching word wins, and for the
// same word the longest keyword wins ("kokosmjölk" before "mjölk").

/** In the order they are shown, roughly a walk through the store. */
export const SHOPPING_CATEGORIES = [
  { key: 'produce', label: 'Frukt och grönt' },
  { key: 'bread', label: 'Bröd' },
  { key: 'meat', label: 'Kött och chark' },
  { key: 'fish', label: 'Fisk och skaldjur' },
  { key: 'vegetarian', label: 'Vegetariskt' },
  { key: 'dairy', label: 'Mejeri och ägg' },
  { key: 'pantry', label: 'Skafferi' },
  { key: 'spices', label: 'Kryddor' },
  { key: 'frozen', label: 'Frys' },
  { key: 'snacks', label: 'Snacks och godis' },
  { key: 'drinks', label: 'Dryck' },
  { key: 'household', label: 'Hushåll' },
  { key: 'other', label: 'Övrigt' },
] as const

export type ShoppingCategory = (typeof SHOPPING_CATEGORIES)[number]['key']

// Common plural and definite endings are added automatically ("tomat" → "tomater", "gurka" → "gurkor").
// "=" in front: only the whole word matches, for short words found inside others.
const KEYWORDS: Partial<Record<ShoppingCategory, string>> = {
  produce: `
    lök, vitlök, purjo, purjolök, gräslök, vitlöksklyfta, vitlöksklyftor, potatis, morot, morötter,
    palsternacka, palsternackor, rotselleri, selleri, rödbeta, rödbetor, kålrot, kålrötter, rättika,
    rädisa, rädisor, tomat, gurka, gurkor, paprika, paprikor, chili, chilifrukt, chilipeppar, jalapeño, jalapeno,
    kål, broccoli, brysselkål, pak choi, zucchini, squash, pumpa, aubergine, avokado, majskolv, sparris,
    svamp, champinjon, kantarell, sallad, salladskål, isberg, ruccola, rucola, spenat, mangold, fänkål,
    kronärtskocka, böngrodd, sockerärta, sockerärtor, ingefära, citrongräs, persilja, koriander,
    basilika, dill, mynta, citronmeliss, dragon, örter, citron, lime, apelsin, clementin, grapefrukt, äpple, päron,
    banan, vindruva, vindruvor, melon, mango, ananas, kiwi, persika, persikor, nektarin, plommon, granatäpple,
    bär, jordgubbe, jordgubbar, hallon, frukt, grönsak, rotfrukt, citronsaft, limesaft, citronjuice, limejuice, citronskal,
    limeskal, apelsinskal, physalis, dadel, dadlar, fikon`,
  bread: `
    bröd, limpa, limpor, baguette, tortilla, fralla, frallor, fröfralla, pitabröd, naan, naanbröd, hamburgerbröd,
    korvbröd, tunnbröd, ciabatta, focaccia, bulle, bullar, croissant, tacobröd, toast, surdegsbröd, lavash, pinsa`,
  meat: `
    kött, färs, korv, chorizo, salsiccia, bacon, sidfläsk, fläsk, skinka, skinkor, salami, prosciutto, pancetta, biff,
    entrecote, entrecôte, kotlett, karré, filé, file, ytterfilé, innerfilé, kyckling, kycklingfilé, kycklinglår,
    kycklingklubba, kycklingklubbor, kalkon, anka, lamm, lammstek, stek, högrev, bog, rostbiff, köttbulle, köttbullar,
    revben, revbensspjäll, leverpastej, lever, isterband, kassler, kebab, pålägg, falukorv, prinskorv, pastrami, nduja,
    grytbitar, lövbiff, fläskytterfilé, mortadella, julskinka, hamburgare, vilt`,
  fish: `
    fisk, lax, torsk, sej, kolja, tonfisk, makrill, sill, strömming, rödspätta, spätta, röding, hoki, gös, abborre,
    laxfilé, torskfilé, sejfilé, fiskfilé, koljafilé, sardin, sardell, ansjovis, räka, räkor, scampi, kräfta, kräftor,
    krabba, hummer, mussla, musslor, bläckfisk, kaviar, löjrom, stenbitsrom, crabsticks, surimi, skaldjur, lutfisk`,
  vegetarian: `
    tofu, tempeh, seitan, quorn, vegofärs, sojafärs, quornfärs, vegokorv, vegobulle, vegobullar, sojakorv, falafel,
    vegobiff, vegetarisk färs, vegansk färs, quornfilé, sojabitar, växtfärs, oumph`,
  dairy: `
    mjölk, fil, filmjölk, gräddfil, yoghurt, yogurt, kvarg, kefir, grädde, vispgrädde, matlagningsgrädde, crème fraiche,
    creme fraiche, crème fraîche, creme fraîche, smör, margarin, ost, ostar, parmesan, mozzarella, fetaost, feta,
    halloumi, ricotta, mascarpone, cheddar, gruyère, gruyere, pecorino, gorgonzola, brie, burrata, västerbottensost,
    färskost, keso, philadelphia, ägg, äggula, äggulor, äggvita, äggvitor, havredryck, havremjölk, mandelmjölk,
    sojamjölk, havregrädde, jäst, bregott, manchego, paneer`,
  pantry: `
    pasta, spaghetti, spagetti, makaron, makaroner, tagliatelle, penne, lasagneplatta, lasagneplattor, fusilli,
    linguine, rigatoni, orzo, gnocchi, nudel, nudlar, ris, bulgur, couscous, quinoa, matvete, mjöl, stärkelse, maizena,
    ströbröd, panko, müsli, flingor, havregryn, gryn, mannagryn, polenta, socker, strösocker, florsocker, sirap,
    honung, sylt, marmelad, mos, äppelmos, bakpulver, bikarbonat, vaniljsocker, vaniljpulver, kakao, kakaopulver,
    torrjäst, choklad, mörk choklad, gelatin, gelatinblad, olja, vinäger, balsamico, ättika, soja, sojasås, fisksås, ostronsås, sås,
    sambal oelek, sriracha, tabasco, ketchup, senap, majonnäs, majonäs, aioli, pesto, tahini, hummus, dressing, salsa,
    buljong, buljongtärning, fond, puré, pure, paprikapuré, krossade tomater, krossad tomat, hela tomater,
    passerade tomater, passata, soltorkade tomater, konserverade tomater, kokosmjölk, kokosgrädde, kokosflingor,
    böna, bönor, haricots verts, kikärta, kikärtor, ärta, ärtor, lins, linser, majs, oliv, oliver, kapris, ättiksgurka,
    saltgurka, inlagd gurka, bostongurka, smörgåsgurka, inlagd lök, currypasta, misopasta, miso, jordnötssmör,
    nötsmör, nöt, nötter, jordnöt, jordnötter, valnötter, cashewnötter, mandel, mandlar, mandelspån, mandelmassa, pinjenöt, pinjenötter,
    frö, frön, sesamfrö, sesamfrön, solrosfrö, solrosfrön, pumpafrö, pumpafrön, linfrö, linfrön, russin, torkad frukt, knäckebröd, skorpa, skorpor, tacoskal, kaffe, =te, rostad lök,
    kondenserad mjölk, risvin, mirin, lingonsylt, mjölkpulver, potatismjöl, potatismos, marsipan, pepparkaka,
    pepparkakor, vaniljsås, bearnaisesås, tacosås, liquid smoke, sardellpasta, tomatpuré`,
  spices: `
    krydda, kryddor, salt, peppar, svartpeppar, vitpeppar, kryddpeppar, cayennepeppar, pulver, paprikapulver,
    chiliflakes, chiliflingor, flakes, curry, garam masala, spiskummin, kummin, kardemumma, kanel, kanelstång,
    kanelstänger, nejlika, kryddnejlika, nejlikor, muskot, muskotnöt, gurkmeja, saffran, oregano, timjan, rosmarin,
    salvia, mejram, lagerblad, fänkålsfrö, fänkålsfrön, korianderfrö, korianderfrön, senapsfrö, senapsfrön,
    spiskumminfrön, stjärnanis, anis, sumak, sumac, zaatar, ras el hanout, five spice, örtkrydda, sju kryddor, vaniljstång,
    vaniljstänger, enbär, kryddmix, tacokrydda, grillkrydda`,
  frozen: `glass, fiskpinne, fiskpinnar, pommes frites, pommes, strips, smördeg, filodeg, isbitar, sorbet, gyoza`,
  snacks: `
    chips, nachos, tortillachips, nachochips, popcorn, godis, kex, kaka, kakor, chokladkaka, chokladkakor, snacks,
    ostbågar, lösgodis, lakrits, klubba, klubbor, digestive, saltkringla, saltkringlor, tuggummi`,
  drinks: `
    juice, saft, läsk, dryck, cider, =öl, lättöl, folköl, starköl, vin, champagne, prosecco, gin, vodka, whisky, konjak,
    cognac, likör, =rom, tequila, tonic, mineralvatten, kolsyrat vatten, bubbelvatten, sodavatten, cola, julmust, must,
    glögg, smoothie, alkoholfritt`,
  household: `
    papper, toalettpapper, hushållspapper, bakplåtspapper, folie, plastfolie, aluminiumfolie, servett, påse, påsar,
    fryspåsar, soppåsar, medel, diskmedel, tvättmedel, sköljmedel, tvål, schampo, balsam, tandkräm, tandborste,
    tandborstar, blöja, blöjor, våtservett, batteri, batterier, ljus, värmeljus, tändstickor, disksvamp,
    disktrasa, disktrasor, maskindisktabletter, disktabletter, deodorant, bindor, tamponger, kattmat, hundmat, kattsand,
    plåster, grillkol, tändvätska, lampa, lampor, tops, duschkräm`,
}

const ENDINGS = ['n', 'en', 'et', 'ar', 'er', 's']

/** "tomat" → "tomater", "gurka" → "gurkor", "bulle" → "bullar". Also builds a few that do not exist. */
function inflections(keyword: string): string[] {
  const forms = ENDINGS.map((ending) => keyword + ending)
  if (keyword.endsWith('a')) forms.push(`${keyword.slice(0, -1)}or`)
  if (keyword.endsWith('e')) forms.push(`${keyword.slice(0, -1)}ar`)
  return forms
}

interface Match {
  keyword: string
  category: ShoppingCategory
}

const suffixes = new Map<string, Match>()
const wholeWords = new Map<string, Match>()
for (const [category, list] of Object.entries(KEYWORDS) as [ShoppingCategory, string][]) {
  for (const raw of list.split(',')) {
    const text = raw.trim().replace(/\s+/g, ' ')
    const keyword = text.replace('=', '')
    const match = { keyword, category }
    if (text.startsWith('=')) {
      wholeWords.set(keyword, match)
      continue
    }
    suffixes.set(keyword, match)
    for (const form of inflections(keyword)) {
      // A listed keyword always beats one that is built with an ending.
      if (!suffixes.has(form)) suffixes.set(form, match)
    }
  }
}

const FROZEN = /(^|[\s,(])(djup)?fryst(a)?($|[\s,)])/
const DRIED = /(^|[\s,(])(torkad|torkat|torkade|malen|malet|malda|mald|stött|stötta)($|[\s,)])/
const FRESH = /(^|[\s,(])(färsk|färskt|färska)($|[\s,)])/
// Sold both fresh (in the vegetable section) and dried (with the spices).
const HERBS = new Set([
  'basilika', 'persilja', 'koriander', 'dill', 'mynta', 'dragon', 'gräslök', 'örter', 'ingefära', 'vitlök',
  'timjan', 'rosmarin', 'oregano', 'salvia', 'mejram', 'chili', 'gurkmeja',
])

export function categorize(name: string, note: string | null = null): ShoppingCategory {
  const full = name.trim().toLowerCase().normalize('NFC')
  const context = `${full}, ${note?.toLowerCase().normalize('NFC') ?? ''}`
  const match = findMatch(full)
  if (!match) return FROZEN.test(context) ? 'frozen' : 'other'
  if (match.category !== 'household' && FROZEN.test(context)) return 'frozen'
  if (HERBS.has(match.keyword)) {
    if (FRESH.test(context)) return 'produce'
    if (DRIED.test(context)) return 'spices'
  }
  return match.category
}

function findMatch(name: string): Match | null {
  // The item itself comes first: "tonfisk i vatten", "smör eller olja", "lök, gul".
  const head = name.split(/[,(/]|\s(?:i|med|till|från|eller|och|utan|à|a)\s/)[0]
  return matchLastWord(head) ?? (head === name ? null : matchLastWord(name))
}

function matchLastWord(text: string): Match | null {
  const words = text.split(/[^\p{L}]+/u).filter(Boolean)
  for (let end = words.length; end > 0; end--) {
    const whole = wholeWords.get(words[end - 1])
    if (whole) return whole
    const phrase = words.slice(0, end).join(' ')
    // From the longest possible ending of the phrase to the shortest.
    for (let start = 0; start < phrase.length; start++) {
      const match = suffixes.get(phrase.slice(start))
      if (match) return match
    }
  }
  return null
}

/** Splits items into the categories that have any, in store order. */
export function groupByCategory<T extends { name: string; note: string | null }>(items: T[]) {
  const groups = new Map<ShoppingCategory, T[]>()
  for (const item of items) {
    const category = categorize(item.name, item.note)
    groups.set(category, [...(groups.get(category) ?? []), item])
  }
  return SHOPPING_CATEGORIES.flatMap(({ key, label }) => {
    const group = groups.get(key)
    return group ? [{ key, label, items: group }] : []
  })
}
