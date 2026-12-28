// J2000 right ascension and declination in degrees. The lines are our own
// finding aids. Reuse a target only when the same patch can stay in view.
const belt = [[83,-0.3],[84.05,-1.2],[85.19,-1.94]];
const rigel = [78.63,-8.2], antares = [247.35,-26.43], shaula = [263.4,-37.1];
const vega = [279.23,38.78], altair = [297.7,8.87], deneb = [310.36,45.28];
const dubhe = [165.93,61.75], megrez = [183.86,57.03];
const targets = {
  // For the large dark figures we mark only the common landmark.
  coalsack: [[192.5,-62.6]],
  pleiades: [[56.8,24.1]],
  cross: [[186.4,-59.6], [[187.79,-57.11],[186.65,-63.1]], [[183.79,-58.75],[191.93,-59.69]]],
  belt: [belt[1], belt],
  orion: [belt[1], [[88.79,7.41],[81.28,6.35],belt[0],rigel,[86.94,-9.67],belt[2],[88.79,7.41]],belt],
  dipper: [[183.86,57.03], [megrez,dubhe,[165.46,56.38],[178.46,53.69],megrez,[193.51,55.96],[200.98,54.93],[206.89,49.31]]],
  scorpius: [[254,-32], [[241.36,-19.81],[240.08,-22.62],[239.71,-26.11]],
    [[240.08,-22.62],[245.3,-25.59],antares,[248.97,-28.22],[252.54,-34.29],[252.97,-38.05],
      [253,-42.36],[258.04,-43.24],[264.33,-43],[266.98,-39.03],[265.62,-39.03],shaula,[262.69,-37.3]]],
  delphinus: [[309.4,14.6], [[308.3,11.3],[309.39,14.6],[309.91,15.91],[311.66,16.12],[310.86,15.07],[309.39,14.6]]],
  cassiopeia: [[14.18,60.72], [[2.29,59.15],[10.13,56.54],[14.18,60.72],[21.45,60.24],[28.6,63.67]]],
  cygnus: [[305.56,40.26], [deneb,[305.56,40.26],[292.68,27.96]], [[296.24,45.13],[305.56,40.26],[311.55,33.97]]],
  lyra: [[282.5,36], [vega,[281.19,37.61],[283.63,36.9],[284.74,32.69],[282.52,33.36],[281.19,37.61]]],
  leo: [[159,18], [[146.46,23.77],[148.19,26.01],[154.99,23.42],[154.99,19.84],[152.65,11.97],
    [168.56,15.43],[177.26,14.57],[168.53,20.52],[154.99,19.84]], [[168.53,20.52],[168.56,15.43]]],
  pegasus: [[352,22], [[346.19,15.21],[345.94,28.08],[2.1,29.09],[3.31,15.18],[346.19,15.21]]],
  triangle: [[296,32], [vega,deneb,altair,vega]],
  canis: [[103,-21], [[95.67,-17.96],[101.29,-16.72],[104.66,-28.97],[107.1,-26.39],[111.02,-29.3]],
    [[101.29,-16.72],[107.1,-26.39]]],
  vega: [vega], altair: [altair], antares: [antares], rigel: [rigel], shaula: [shaula],
  sirius: [[101.29,-16.72]], aldebaran: [[68.98,16.51]], arcturus: [[213.92,19.18]],
  canopus: [[95.99,-52.7]], achernar: [[24.43,-57.24]], spica: [[201.3,-11.16]],
};

const charts = ['International Astronomical Union', 'https://www.iau.org/IAU/Astronomy-FAQs/Constellations.aspx'];
const africa = ['Astronomical Society of Southern Africa', 'https://assa.saao.ac.za/astronomy-in-south-africa/ethnoastronomy/'];
const arctic = ['Indigenous Corporate Training', 'https://www.ictinc.ca/blog/a-brief-look-at-indigenous-star-names'];
const china = ['Hong Kong Space Museum', 'https://hk.space.museum/en/web/spm/resources/curators-blog/2020/08/chinese-valentine-s-day-when-altair-and-vega-meet.html'];
const india = ['India Meteorological Department', 'https://packolkata.imd.gov.in/panchang/en/nakshatra_division'];
const japan = ['National Astronomical Observatory of Japan', 'https://eco.mtk.nao.ac.jp/koyomi/faq/stars.html.en'];
const maori = ['Te Ara · Encyclopedia of New Zealand', 'https://teara.govt.nz/en/diagram/5159/matariki-in-the-night-sky'];
const hawaii = ['Polynesian Voyaging Society', 'https://archive.hokulea.com/ike/hookele/hawaiian_star_lines.html'];

export const ANDEAN = 'Andes';
export const worldFigures = [];
function guide(tradition, defaultSource, entries) {
  for (const [id, target, name, description, story, [credit, source] = defaultSource] of entries) {
    const [anchor, ...lines] = targets[target];
    // The hunter is centred on the belt, so it also opens the belt comparisons.
    worldFigures.push({ id, tradition, target: target === 'orion' ? 'belt' : target, name, title: name + ' · ' + description,
      story, credit, source, anchors: [anchor], lines });
  }
}

guide('Western star charts', charts, [
  ['orion','orion','Orion','The hunter','Find the three stars of the belt. Red Betelgeuse and blue-white Rigel stand at opposite corners of the hunter in Greek mythology.',
    ['NASA Science','https://science.nasa.gov/universe/stories/quick-reads/discovering-the-universe-through-the-constellation-orion/']],
  ['scorpius','scorpius','Scorpius','The scorpion','Start at the reddish heart, Antares, then follow the long curve down the body and back around to the sting.'],
  ['dipper','dipper','Big Dipper','Ursa Major','Four stars form a bowl and three trace a curved handle. This familiar pattern is just part of the Great Bear.'],
  ['cassiopeia','cassiopeia','Cassiopeia','The queen','Five bright stars zigzag low in the northern sky from Cajas. As the sky turns, the same shape can look like a W or an M.'],
  ['cygnus','cygnus','Cygnus','The swan','Trace the long neck from Deneb at the tail toward Albireo at the beak. The wings cross the Milky Way.'],
  ['lyra','lyra','Lyra','The lyre','Start at Vega. Look beside it for a little slanted box of fainter stars marking the body of the instrument.'],
  ['leo','leo','Leo','The lion','Find Regulus at the base of a curved sickle of stars. Across the lion’s body a triangle points to Denebola at the tail.'],
  ['pegasus','pegasus','Great Square','Pegasus','Four stars frame a wide, nearly empty square. Alpheratz, one of its corners, belongs to neighbouring Andromeda.'],
  ['canis','canis','Canis Major','The great dog','Extend Orion’s belt toward Sirius. Look beyond this bright star for the triangle at the dog’s hindquarters.'],
  ['delphinus','delphinus','Delphinus','The dolphin','Look for a tiny diamond with a trailing star just beyond Altair. The diamond is small enough to cover with a few fingers at arm’s length.'],
  ['triangle','triangle','Summer Triangle','Three constellations','Connect Vega in Lyra, Altair in Aquila and Deneb in Cygnus. The name refers to northern summer. The triangle spans three separate constellations.'],
]);

guide('Guarani Mbya', ['Os conhecimentos astronômicos dos Guarani Mbya · p. 181','https://biblioteca.funai.gov.br/media/pdf/LIVROS/MFN-46896.pdf#page=181'], [
  ['guyra','coalsack','Guyra nhandu','Rhea','In this Guarani Mbya winter figure, the Coalsack marks the rhea’s head. Follow the Milky Way toward Antares to imagine the reach of its tail.'],
]);
guide('Inuit', arctic, [
  ['ullaktut','belt','Ullaktut','Three runners','In one Inuit telling, three hunters run across the sky. Look for the short, evenly spaced line that forms Orion’s Belt on Western charts.'],
]);
guide('Cree', arctic, [
  ['chiefs','belt','Three Chiefs','Belt stars','Some Cree communities identify three chiefs in this row of stars. Compare their spacing with the much wider pairs of stars framing them.'],
]);
guide('Ancient Egypt', ['The Metropolitan Museum of Art','https://www.metmuseum.org/essays/telling-time-in-ancient-egypt'], [
  ['sopdet','sirius','Sopdet','Sirius at dawn','In ancient Egypt, the first glimpse of Sirius before sunrise came around the time of the Nile flood. Its return may once have marked the new year.'],
]);
guide('Southern Africa', africa, [
  ['dithutlwa','cross','Dithutlwa','Giraffes','In Sotho, Tswana and Venda accounts, the stars of the Cross mark male giraffes. The two bright Pointers nearby are female giraffes.'],
  ['makolobe','belt','Makolobe','Three pigs','In a Sotho reading of this sky, three pigs run in a row. Look for their pursuers, the dogs, in the shorter line hanging from the belt.'],
  ['isilimela','pleiades','isiLimela','Digging stars','Xhosa observers watched for the Pleiades to return in June. The cluster gave its name to a month associated with new life.'],
  ['naka','canopus','Naka','Horn star','A Sotho account describes a search for Canopus toward the end of May. A chief could reward the first person to spot it with a cow.'],
  ['tshinanga','achernar','Tshinanga','Little horn','Follow the long axis of the Southern Cross southward and on across the sky. Achernar is the little horn in Venda star lore.'],
  ['gakgala','delphinus','Gakgala','Mopane worm','In Setswana this small pattern is a mopane worm. Look for a close knot of four stars with a fifth trailing behind.'],
]);
guide('Arabic star names', ['Sky & Telescope','https://skyandtelescope.org/astronomy-news/meet-aldebaran-the-bulls-eye/'], [
  ['dabaran','aldebaran','Al Dabaran','The follower','Watch the Pleiades rise and then look for the orange star following them. Its Arabic name survives in the modern name Aldebaran.'],
]);
guide('China', china, [
  ['weaver','vega','Weaver Girl','Vega','In the Qixi story the Weaver Girl and the Cowherd live on opposite banks of the celestial river. Find her in bright Vega.'],
  ['cowherd','altair','Cowherd','Altair','Across the Milky Way from Vega shines Altair. The lovers meet on the seventh day of the seventh lunar month in the Qixi story.'],
  ['xin','antares','Xin','Heart mansion','Look for a red star with a fainter companion on each side. Antares is the second star in the Heart mansion of the Chinese sky.',
    [china[0],'https://hk.space.museum/en/web/spm/resources/teachers-corner/constellations-and-myths/chinese-starlore.html']],
]);
guide('India · Nakshatras', india, [
  ['krittika','pleiades','Krittika','Alcyone','The Indian national almanac lists a principal star for each of 27 lunar divisions. For Krittika, look into the Pleiades for Alcyone.'],
  ['rohini','aldebaran','Rohini','Aldebaran','Rohini follows Krittika in the almanac. Its marker is orange Aldebaran, at one tip of the V of stars near the Pleiades.'],
  ['jyestha','antares','Jyestha','Antares','Find the reddish star at the bend of Scorpius. Antares marks the eighteenth division in this sequence of nakshatras.'],
  ['mula','shaula','Mula','Shaula','Follow the curve of Scorpius from Antares to the close pair at its sting. The brighter star, Shaula, marks the nineteenth division.'],
]);
guide('Japan', japan, [
  ['orihime','vega','Orihime','Vega','At Tanabata, look for Orihime in Vega, the brightest corner of the Summer Triangle. Hikoboshi shines across the Milky Way.'],
  ['hikoboshi','altair','Hikoboshi','Altair','Find Altair between two fainter stars. This corner of the Summer Triangle is Hikoboshi in the Tanabata story.'],
  ['subaru','pleiades','Subaru','Pleiades','The Japanese name for this tight cluster also belongs to the Subaru Telescope on Maunakea in Hawaiʻi.',
    [japan[0],'https://www.nao.ac.jp/en/gallery/weekly/2015/20150512-subaru.html']],
  ['murikabushi','pleiades','Murikabushi','Yaeyama Islands','In the Yaeyama Islands this cluster is called Murikabushi. A telescope on Ishigaki Island carries the local name.',
    [japan[0],'https://www.nao.ac.jp/en/telescopes/murikabushi/']],
]);
guide('Māori · Aotearoa', maori, [
  ['matariki','pleiades','Matariki','New year','For many Māori communities the reappearance of this cluster before dawn in Aotearoa signals the new year. Some iwi look to Puanga instead.',
    [maori[0],'https://teara.govt.nz/en/matariki-te-tau-hou-maori/page-1']],
  ['tautoru','belt','Tautoru','Three stars','Find the three stars in a short line. Extend it past orange Taumata-kuku toward the little cluster of Matariki.'],
  ['puanga','rigel','Puanga','Rigel','Look to the side of Tautoru for this blue-white star. Ngāi Tahu in the South Island call it Puaka.'],
  ['takurua','sirius','Takurua','Sirius','Trace the line of Tautoru away from Matariki. It leads toward Takurua, a brilliant star in the winter sky of Aotearoa.'],
  ['taumata','aldebaran','Taumata-kuku','Aldebaran','This orange star lies along the path from Tautoru toward Matariki. Use it as a stepping stone to find the cluster.'],
]);
guide('Hawaiian wayfinding', hawaii, [
  ['nahiku','dipper','Nā Hiku','Seven stars','Follow the arc of the handle of these seven stars. Extend the curve toward Hōkūleʻa, a guide star for voyages to Hawaiʻi.'],
  ['hokulea','arcturus','Hōkūleʻa','Arcturus','This star passes nearly overhead in Hawaiʻi. From Cajas, watch it cross the sky north of the point directly above you.'],
  ['nakao','belt','Nā Kao','Darts','Look for three darts in a line. In the Polynesian Voyaging Society’s guide, two pairs of bright stars frame them like a string figure.'],
  ['hanai','cross','Hānaiakamalama','Southern Cross','Find the two bright Pointers in the south and follow them to the Cross. The voyaging guide links these stars to others across the sky.'],
  ['hikianalia','spica','Hikianalia','Spica','The Hawaiian star line connects the north and south skies. Two stars on the narrow side of Meʻe, also called Corvus, point toward Spica.'],
]);
guide('Euahlayi · Australia', ['University of Melbourne · Ghillar Michael Anderson’s account','https://pursuit.unimelb.edu.au/articles/coins-and-constellations'], [
  ['gawarrgay','coalsack','Gawarrgay','Emu','Find the emu’s head in the dark Coalsack beside the Cross. In northern New South Wales, its changing pose in the sky follows the seasonal life of emus on the ground.'],
]);
