// scripts/auto-gen.js
import fs from "fs";
import "dotenv/config";
import path from "path";
import axios from "axios";
import pLimit from "p-limit";
import prompts from "prompts";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { tradeValueFormatForRosterPositions } from "../../lib/stream/trade-data.js";
import { buildPlayerRecords } from "../../lib/leaderboards/player-records.js";

// NFL season year helper:
// Jan/Feb still count as previous season; March+ counts as the new season year.
function getCurrentSeason(d = new Date()) {
  const dt = d instanceof Date ? d : new Date(d);
  const y = dt.getFullYear();
  const m = dt.getMonth() + 1; // 1-12
  return m <= 2 ? y - 1 : y;
}

/** =================== CONSTANTS =================== */
const CONCURRENCY = 5;
const RETRIES = 6;
const REQUEST_TIMEOUT_MS = 20_000;
const MAX_WEEKS = 18;
// "current year" here means the current NFL season, not calendar year.
const CURRENT_YEAR = String(getCurrentSeason());


const BACKUP_DIR = "auto";        // outputs go here
const PLAYER_FILE = path.join(BACKUP_DIR, "sleeper_players.json");

// Per-year naming
const perYearLeaderboards = (y) => path.join(BACKUP_DIR, `leaderboards_${y}.json`);
const perYearPlayerRecords = (y) => path.join(BACKUP_DIR, `player_records_${y}.json`);
const perYearManifest    = (y) => path.join(BACKUP_DIR, `weekly_manifest_${y}.json`);
const perYearPart        = (y, i) => path.join(BACKUP_DIR, `weekly_rosters_${y}_part${i}.json`);

const MAX_CHUNK_SIZE = 23 * 1024 * 1024; // ~23 MiB headroom < Cloudflare 25 MiB

const limit = pLimit(CONCURRENCY);
const axiosInstance = axios.create({ timeout: REQUEST_TIMEOUT_MS });

// ✅ Combined maps for multiple leaderboards
const LEAGUE_MAP = {
  "2024": {
    dynasty: {
      name: "2024 Dynasty",
      divisions: {
      "Dynasty Leagues": [
        "1048724101956759552",
        "1048816365022470144",
        "1049013976874565632",
        "1049167929297723392",
        "1056426042719637504",
        "1056674173751250944",
        "1057068627473616896",
        "1058622402705436672",
        "1059232900375216128",
        "1059369854685294592",
        "1101337091729977344",
        "1101337456936439808",
        "1103879314824585216",
        "1104456170539982848",
        "1104474138405683200",
        "1126351293326544896"
      ]
    }
    },

    big_game: {
      name: "2024 Big Game",
      divisions: {
      "The Boys": [
        "1123827987570470912",
        "1123827803780186112",
        "1123827724960866304",
        "1123827660926406656",
        "1123827573617790976",
        "1123827490755031040",
        "1123827419460358144",
        "1123826825777467392"
      ],
      "Character Unlocks": [
        "1120745038469898240",
        "1120744950632632320",
        "1120744871058325504",
        "1120744703345000448",
        "1120744628711464960",
        "1120744525225459712",
        "1120744406925012992",
        "1120744290046541824"
      ],
      "Transformers": [
        "1109161129844101120",
        "1109161054732509184",
        "1109160979520184320",
        "1109160915569790976",
        "1109160492251127808",
        "1109160423368114176",
        "1109160351624515584",
        "1109160258435620864"
      ],
      "Pokemon": [
        "1106606152273727488",
        "1106606009629392896",
        "1106605854230482944",
        "1106605702665302016",
        "1106604722338979840",
        "1106604579740983296",
        "1106604289545482240",
        "1106604184754995200"
      ],
      "The ALL-STARS": [
        "1102374857863458816",
        "1102374736048275456",
        "1102374644071370752",
        "1102374549376720896",
        "1102374448537141248",
        "1102374353548828672",
        "1088645433498439680",
        "1081753145581162496"
      ],
      "Wizards and Warriors": [
        "1100462770123812864",
        "1100462557040660480",
        "1100462473905364992",
        "1100462329713479680",
        "1100462231411724288",
        "1100462153955418112",
        "1100462033612464128",
        "1100461937919348736"
      ],
      "The Heroes": [
        "1097054393586876416",
        "1097054293028331520",
        "1097054186648264704",
        "1097054091819319296",
        "1097053931659767808",
        "1097053837711527936",
        "1097053733990666240",
        "1097053655536066560"
      ],
      "The Villains": [
        "1094775022285107200",
        "1094774938206117888",
        "1094774852499759104",
        "1094774756039106560",
        "1094774685465763840",
        "1094774609586569216",
        "1094774520990277632",
        "1094774407458836480"
      ],
      "Gamer Realms": [
        "1092893132527665152",
        "1092893037111468032",
        "1092892947454087168",
        "1092892689089093632",
        "1092892599247081472",
        "1092892469240352768",
        "1092892287249661952",
        "1092892096933076992"
      ],
      "The Avengers": [
        "1090889545148665856",
        "1090889465624707072",
        "1090889386742325248",
        "1090889279007440896",
        "1090889181473189888",
        "1090889076716158976",
        "1090888946046820352",
        "1090888770674688000"
      ],
      "Star Wars": [
        "1087967573192347648",
        "1087967532830502912",
        "1087967486353502208",
        "1087967410218520576",
        "1087966732775428096",
        "1087965448508989440",
        "1087965394754793472",
        "1087965328610586624"
      ],
      "Game of Thrones": [
        "1078876267329482752",
        "1078876226141376512",
        "1078876173062586368",
        "1078876134856581120",
        "1078875929419698176",
        "1078875880124039168",
        "1078875816169324544",
        "1078875756106878976"
      ]
    }
    },

    mini_game: {
      name: "2024 Mini Game",
      divisions: {
      "Division 400s": [
        "1073400683329626112",
        "1073400568598634496",
        "1073400452538105856",
        "1073043826694119424",
        "1073043745089724416",
        "1073043643453284352",
        "1072399897200009216",
        "1072398487989485568",
        "1072398277724721152",
        "1072398149798490112"
      ],
      "Division 300s": [
        "1070581685659582464",
        "1070581544504426496",
        "1070581446688997376",
        "1070581270146621440",
        "1070522179030323200",
        "1069726832582291456",
        "1069726503388139520",
        "1069726435675426816",
        "1069725978546528256",
        "1069725905272111104"
      ],
      "Division 200s": [
        "1068037348614598656",
        "1068037270491484160",
        "1068037204884267008",
        "1068037126656184320",
        "1067531836819107840",
        "1066628223301251072",
        "1066627744857022464",
        "1066553981574496256",
        "1066552445989371904",
        "1065786845549748224"
      ],
      "Division 100s": [
        "1065347348668203008",
        "1065346719510142976",
        "1065325446180548608",
        "1064463087685799936",
        "1063182022790819840",
        "1063169253563625472",
        "1062933033910689792",
        "1062197844603387904",
        "1062181042263511040",
        "1061534392134344704"
      ]
    }
    },

    redraft: {
      name: "2024 Redraft",
      divisions: {
      "High Tier": [
        "1118637578028285952",
        "1118637496344186880",
        "1118325660805705728",
        "1049771874726744064",
        "1049771551287676928",
        "1049768407602036736",
        "1049768201309167616",
        "1049767991623626752",
        "1049766980884590592",
        "1049766361402511360"
      ],
      "Mid Tier": [
        "1118637390748303360",
        "1049774069039955968",
        "1049774029626195968",
        "1049773996243689472",
        "1049773289264480256",
        "1049773246419480576",
        "1049773189305692160",
        "1049773145559482368",
        "1049773102924410880",
        "1049772301636067328"
      ],
      "Low Tier": [
        "1118571787685613568",
        "1118326982288277504",
        "1049776813788291072",
        "1049776758406848512",
        "1049776727305830400",
        "1049776337101291520",
        "1049776280344514560",
        "1049776237184716800",
        "1049776188291534848",
        "1049774988112576512"
      ]
    }
    }
  },

  "2025": {
    big_game: {
      name: "2025 Big Game",
      divisions: {
      "The Boys": [
        "1253784223572054016",
        "1253784097361248256",
        "1253783958911467520",
        "1253783829345210368",
        "1253783490437066753",
        "1253783230419582976",
        "1253783033773838336",
        "1253782672942043136"
      ],
      "Character Unlocks": [
        "1248759493509001216",
        "1248759399116185600",
        "1248759321198604288",
        "1248759237685825536",
        "1248759094936870912",
        "1248758997247332352",
        "1248758889822814208",
        "1248758806159052800"
      ],
      "Transformers": [
        "1245939198322544640",
        "1245939058090192896",
        "1245938950132998144",
        "1245938807111426048",
        "1245938520757915648",
        "1245938351500963841",
        "1245938209041416192",
        "1245938023556730880"
      ],
      "Pokemon": [
        "1241186240582131712",
        "1241186167072763904",
        "1241186039402332160",
        "1241185929842937856",
        "1241185833717878784",
        "1241185729577484288",
        "1241185496642637824",
        "1241185404669927424"
      ],
      "The ALL-STARS": [
        "1240082544733470720",
        "1240082455893901312",
        "1240082381742813184",
        "1240082270786695168",
        "1240082146673049600",
        "1240082057686683648",
        "1240081924945346560",
        "1236751178050568192"
      ],
      "Wizards and Warriors": [
        "1237598618643337216",
        "1237598399469977600",
        "1237598175703867393",
        "1237598033231757312",
        "1237597756629987328",
        "1237597551729848321",
        "1237597386453295104",
        "1237596915722354688"
      ],
      "The Heroes": [
        "1235975021411704832",
        "1235974950532161536",
        "1235974863114469376",
        "1235974768860082176",
        "1235974680179908608",
        "1235974574781235200",
        "1235974467520303104",
        "1235974358736838656"
      ],
      "The Villains": [
        "1233583711300104192",
        "1233583574993608704",
        "1233583369338486784",
        "1233583172818583552",
        "1233582893779914752",
        "1233582758832386048",
        "1233582625105383424",
        "1233582422252081152"
      ],
      "Gamer Realms": [
        "1231279725565972480",
        "1231279535404613632",
        "1231279411060289536",
        "1231279270848901120",
        "1231278695730130944",
        "1231278520894763008",
        "1231278376124157952",
        "1231278150952960000"
      ],
      "The Avengers": [
        "1229235507087556608",
        "1229235325600026624",
        "1229235149107904512",
        "1229234920463802368",
        "1229234429591818240",
        "1229234146241429504",
        "1229234040515596288",
        "1229234687747051521"
      ],
      "Star Wars": [
        "1226611943922466816",
        "1226611763462549504",
        "1226611529588150272",
        "1226611356535365632",
        "1226610902124482560",
        "1226610663971885056",
        "1226610355413729280",
        "1226608580069687296"
      ],
      "Game of Thrones": [
        "1223841783251738624",
        "1223841691383902208",
        "1223841609146175488",
        "1223841523267801088",
        "1223841415503544320",
        "1223841322201255936",
        "1223841175513874432",
        "1223841048342564864"
      ]
    }
    },

    mini_game: {
      name: "2025 Mini Game",
      divisions: {
      "Division 400s": [
        "1211877557809463296",
        "1211877422299873280",
        "1211877319031926784",
        "1211877193861308416",
        "1211877061417775105",
        "1211876924498919424",
        "1211876342157557760",
        "1211876246275768320",
        "1211876146774290432",
        "1211876028306182144"
      ],
      "Division 300s": [
        "1203413320967667712",
        "1203413200247205888",
        "1203413085184860160",
        "1203412975302479872",
        "1203412646611660800",
        "1203412353681477632",
        "1203412222689157120",
        "1203412032636850176",
        "1203411785261006848",
        "1203411633628528640"
      ],
      "Division 200s": [
        "1197791545584001024",
        "1197791409764048896",
        "1197791127445446656",
        "1197790908414689280",
        "1197790768404643854",
        "1197790562833420288",
        "1197790405148557312",
        "1197790201145987072",
        "1197789969783980032",
        "1197395516766289920"
      ],
      "Division 100s": [
        "1193787275249246208",
        "1193787064344080384",
        "1193786911548526592",
        "1193786714844381184",
        "1193786499282890752",
        "1193786240147550208",
        "1193785541374545920",
        "1193785376887574528",
        "1193784925865218048",
        "1193784514820370432"
      ]
    }
    },

    redraft_2025: {
      name: "2025 Redraft",
      divisions: {
      "All": [
        "1255288335568490496",
        "1255288192051990528",
        "1255287978423504896",
        "1255287803600715776",
        "1255287431989575680",
        "1255287171217113089",
        "1255286216937459712",
        "1255285810786209792",
        "1255285320170090496",
        "1255285048068812802",
        "1260058816246972419",
        "1260061892144013312",
        "1260061737114152960",
        "1260061563801317376",
        "1260061342925082624",
        "1260061213673390080",
        "1260061038875770880",
        "1260060871627907072",
        "1260059097022087169",
        "1260058202859393024"
      ]
    }
    },

    gauntlet: {
      name: "2025 Gauntlet",
      divisions: {
      "Romans": [
        "1248763372128706560",
        "1248762972466073600",
        "1231418044421521408",
        "1231417737801105408",
        "1218702306590072832",
        "1218702136909512705",
        "1212974613181513728",
        "1212974482948378624"
      ],
      "Greeks": [
        "1248762436618567680",
        "1248761188276240384",
        "1231417454689779712",
        "1231417314214154240",
        "1218701899885191168",
        "1218701807333675008",
        "1212974238936350721",
        "1212974099479941120"
      ],
      "Egyptians": [
        "1248760700227047424",
        "1248759939321577472",
        "1231417137134841856",
        "1231416906401984512",
        "1218701651540459520",
        "1218701332836265984",
        "1212973917774290944",
        "1212967422475112448"
      ]
    }
    },

    dynasty: {
      name: "2025 Dynasty",
      divisions: {
      "Heroes of Dynasty": [
        "1211843117481730048",
        "1211843011340668928",
        "1211842907326136320",
        "1208194980154200081",
        "1201362833741185024",
        "1201362405729251328",
        "1195877478497783808",
        "1195877324013191168",
        "1193232605812826112",
        "1193089764030472192",
        "1189763370874486784",
        "1189763229441921024",
        "1189763145483796480",
        "1189762980392165376",
        "1189426381956354048",
        "1189763535369687040"
      ],
      "Dragons of Dynasty": [
        "1183218710324412416",
        "1183216824196034560",
        "1183215347088457728",
        "1183212007243186176",
        "1183209678813143040",
        "1183207209777987584",
        "1183205535590719488",
        "1183192311432261632",
        "1183190574903320576",
        "1183188650580836352",
        "1183184007500521472",
        "1183181430795624448",
        "1183178974482612224",
        "1183165958661529600",
        "1183163017793847296",
        "1183160615865257984"
      ]
    }
    }
  },

  "2026": {
    mini_game: {
      name: "2026 Mini Leagues",
      divisions: {
      "Nintendo": [
        "1322076369005314048",
        "1322075775804923904",
        "1322075702975033344",
        "1322075603880398848",
        "1322075478533623808",
        "1322075339597312000",
        "1322075179601379328",
        "1322075063494660096",
        "1322074978375454720",
        "1322074880648159232"
      ],
      "Playstation": [
        "1325487294924222464",
        "1325487235352494080",
        "1325487155979485184",
        "1325487086437961728",
        "1325487025964466176",
        "1325486937737265152",
        "1325486871177859072",
        "1325486815091621888",
        "1325486742375002112",
        "1325486660539944960"
      ],
      "Xbox": [
        "1327688611327377408",
        "1327688540569493504",
        "1327688467395674112",
        "1327688399196266496",
        "1327688257651081216",
        "1327688153456189440",
        "1327688079313489920",
        "1327687995767128064",
        "1327687904905945088",
        "1327687791043153920"
      ],
      "PC": [
        "1328085567639924736",
        "1328085676679270400",
        "1328513807437291520",
        "1328513875825410048",
        "1328513958763581440",
        "1328514037998190592",
        "1328514127802425344",
        "1328514207821369344",
        "1328514348250824704",
        "1328514442505224192"
      ],
      "Sega": [
        "1329878557714837504",
        "1329897689894121472",
        "1329897918852788224",
        "1329898059491983360",
        "1329898167029731328",
        "1329898297325780992",
        "1329898380775661568",
        "1329898481568993280",
        "1329906065076162560",
        "1329906118327037952"
      ],
      "Final Bosses": [
        "1332488558723751936",
        "1332488926635528192",
        "1332489024530563072",
        "1332489327069900800",
        "1332489400898027520",
        "1332489529172430848",
        "1332490179000172544",
        "1332493429552201728",
        "1332493520056913920",
        "1332493596217049088"
      ],
      "Toons": [
        "1334934837483540480",
        "1334933820603899904",
        "1334934139647836160",
        "1334934415486238720",
        "1334934584827084800",
        "1334935104878821376",
        "1334935367379320832",
        "1334935559205838848",
        "1334935827444150272",
        "1334935993945460736"
      ],
      "Legends": [
        "1337523031785889792",
        "1337523329870880768",
        "1337523469478268928",
        "1337523552991080448",
        "1337523645689372672",
        "1337523732272390144",
        "1337523808470335488",
        "1337523882424291328",
        "1337523948765593600",
        "1337524117611483136"
      ]
    }
    },

    dynasty: {
      name: "2026 Dynasty",
      divisions: {
      "Heroes of Dynasty": [
        "1315039484554776576",
        "1315023004106752000",
        "1315018936684658688",
        "1315029690401947648",
        "1315020623981842432",
        "1315027561574563840",
        "1315041079392747520",
        "1315018232549089280",
        "1315041902415843328",
        "1315024118852128768",
        "1315025904832888832",
        "1315029075848339456",
        "1315038879308320768",
        "1315775914004475904",
        "1315026848060547072",
        "1315042841793146880"
      ],
      "Beasts of Dynasty": [
        "1319508788817956864",
        "1322319080929132544",
        "1322319150873313280",
        "1322319730991693824",
        "1322319302640013312",
        "1322319890660487168",
        "1322319945744289792",
        "1322320007924838400",
        "1319528514113769472",
        "1319712919067308032",
        "1319713784654200832",
        "1320194313048567808",
        "1320194643614236672",
        "1320195517342318592",
        "1320196960208035840",
        "1322318861818679296"
      ],
      "Dragons of Dynasty": [
        "1314430212712181760",
        "1314644748421591040",
        "1314442585313378304",
        "1314654381701877760",
        "1314630617110949888",
        "1314635156891373568",
        "1314283533828636672",
        "1314639843577319424",
        "1314643056779100160",
        "1314653250602950656",
        "1314636906172002304",
        "1314438595980840960",
        "1314652018442252288",
        "1314631774092943360",
        "1314647110108352512",
        "1314418499895967744"
      ]
    }
    },

    highlander: {
      name: "2026 Highlander",
      divisions: {
      "Ballsville": [
        "1323455097815990272",
        "1331454433736785920",
        "1331454615887036416",
        "1331454816571904000",
        "1331454980887973888",
        "1331455057769529344",
        "1331454251007758336",
        "1331454535507386368",
        "1331454727736541184",
        "1331454891209560064"
      ]
    }
    },

    big_game: {
      name: "2026 Big Game",
      divisions: {
      "Game of Thrones": [
        "1350298869736407040",
        "1350299115740749824",
        "1350299691270557696",
        "1350299981277302784",
        "1350300203197935616",
        "1350300392579137536",
        "1350300646472966144",
        "1350301002535796736"
      ],
      "Star Wars": [
        "1352357019310395392",
        "1352356823507693568",
        "1352356749092327424",
        "1352356635393134592",
        "1352356476185751552",
        "1352356379897126912",
        "1352356071745785856",
        "1352355968557535232"
      ],
      "The Avengers": [
        "1353769839096762368",
        "1353769775506944000",
        "1353769664802488320",
        "1353769555637317632",
        "1353769448267329536",
        "1353769380747444224",
        "1353769259280392192",
        "1353769165785157632"
      ],
      "Gamer Realms": [
        "1354682140888924160",
        "1354682003559022592",
        "1354681531783729152",
        "1354681390351810560",
        "1354681279047544832",
        "1354681185208389632",
        "1354681066576711680",
        "1354680909260926976"
      ],
      "Villains": [
        "1356815291178291200",
        "1356815161863708672",
        "1356815029785092097",
        "1356814919818817536",
        "1356814781159321600",
        "1356814650037010433",
        "1356814528058249216",
        "1356814297052758016"
      ],
      "Character Unlocks": [
        "1364044273669926912",
        "1364044063598215168",
        "1364043691265658880",
        "1364043495941083136",
        "1364043279460503552",
        "1364043174292496384",
        "1364043038858416128",
        "1364042928212697088"
      ],
      "Transformers": [
        "1363694365750353920",
        "1363694183746916352",
        "1363694063823380480",
        "1363693992067231744",
        "1363693894184734720",
        "1363693818691457024",
        "1363693705315250176",
        "1363693534951006209"
      ],
      "Pokemon": [
        "1363325954117627904",
        "1363325884542521344",
        "1363325803990904832",
        "1363325673556426752",
        "1363325610415386624",
        "1363325531541471232",
        "1363325446623608832",
        "1363325340247670784"
      ],
      "Heroes": [
        "1357932254621335552",
        "1357932172731748353",
        "1357932103659962368",
        "1357931968372678656",
        "1357931889821757440",
        "1357931774641979392",
        "1357931630521491456",
        "1357931480134746112"
      ],
      "Wizards and Witches": [
        "1360758091947196416",
        "1360757997101383680",
        "1360757927077507072",
        "1360757845926121472",
        "1360757711804846080",
        "1360757594855071744",
        "1360757492434358272",
        "1360757359789486080"
      ],
      "The All-Stars": [
        "1361846235660582912",
        "1361846046828810240",
        "1361845863252520960",
        "1361845662798352384",
        "1361845477041012736",
        "1361845101202010112",
        "1361844861845643264",
        "1361844641548214272"
      ],
      "The Boys": [
        "1365414795423019008",
        "1365414639831109632",
        "1365414535799783424",
        "1365414412759871488",
        "1365414170975023104",
        "1365413994688434176",
        "1365413816875102208",
        "1365413670825230336"
      ],
      "Wrestlers": [
        "1352446081316720640",
        "1352447010174685184",
        "1352447438161481728",
        "1352447892979224576",
        "1352449041329311744",
        "1352450005054525440",
        "1352450440221986816",
        "1352450746762686464"
      ],
      "Pokemon Gen2": [
        "1362089656727912448",
        "1362089919639482368",
        "1362090341628391424",
        "1362090688560234496",
        "1362091071311458304",
        "1362091887325880320",
        "1362092244907102208",
        "1362092491666395136"
      ],
      "Speedsters": [
        "1368398544628641792",
        "1368764648735649792",
        "1368764581568057344",
        "1368764486877446145",
        "1368764293561991168",
        "1368764074980028416",
        "1368763933975932928",
        "1368763774231650304"
      ],
      "Matriarchs": [
        "1369009037244387328",
        "1369009382494310400",
        "1369009692499546112",
        "1369009931402903552",
        "1369010151402528768",
        "1369010380029837312",
        "1369010586867757056",
        "1369010801490264064"
      ],
      "Destroyers": [
        "1370426795488186368",
        "1370427344673570816",
        "1370427545442320384",
        "1370427872786800640",
        "1370428062990094336",
        "1370428272201969664",
        "1370428473117507584",
        "1370428646572969984"
      ],
      "Masters": [
        "1370581151109885952",
        "1370583766732410880",
        "1370584217729105921",
        "1370585633952632832",
        "1370586782822854656",
        "1370587910419542016",
        "1370588866024595456",
        "1370589474219651072"
      ],
      "Anime": [
        "1376915141689380864",
        "1377440986434670592",
        "1376948762575929344",
        "1376949006495678464",
        "1376949223156625408",
        "1377441461246660608",
        "1376951007237390336",
        "1376951077487804416"
      ],
      "Versus Leagues": [
        "1378610708517781504",
        "1378610349795717120",
        "1378608295547269120",
        "1378607946371444736",
        "1378607476592631808",
        "1378607145418780672",
        "1378487352082579456",
        "1378431153677021184"
      ]
    }
    },

    gauntlet: {
      name: "2026 Gauntlet",
      divisions: {
      "Gods": [
        "1368046721988317184",
        "1368046224057331712",
        "1368048138748723200",
        "1368045770267201536",
        "1373199873448370176",
        "1373181795612266496",
        "1373190397152489472",
        "1373201070569840640",
        "1368059108690771968",
        "1368057496664567808",
        "1373200365557657600",
        "1368047546869481472",
        "1368057013564641280",
        "1368048798735040512",
        "1368047135005614080",
        "1373200831129591808",
        "1373199419796623360",
        "1373198656332660736",
        "1373200535796092928",
        "1368058472381300736",
        "1373198987263238144",
        "1373201295388725248",
        "1366929995691233280",
        "1373199586134355968"
      ]
    }
    },

    redraft: {
      name: "2026 Redraft",
      divisions: {
      "Redraft ($25)": [
        "1381795979614756864",
        "1381797002714550272",
        "1381796083264397312",
        "1381796206534995968",
        "1381796320213241856",
        "1381796453210415104",
        "1381796573725360128",
        "1381796675210715136",
        "1381796784434601984",
        "1381796886897233920"
      ]
    }
    },

    auction: {
      name: "2026 Auction (Unnofficial)",
      divisions: {
      "Ballsville": [
        "1386228631402987520",
        "1396896760512647168",
        "1386524014771466240",
        "1386926892984070144",
        "1388749852015337472",
        "1388750209021902848",
        "1388750410235265024",
        "1391255153511772160",
        "1391445998986887168",
        "1394475862589460480"
      ]
    }
    }
  }
};

if (typeof LEAGUE_MAP === "undefined") {
  console.error("❌ LEAGUE_MAP is missing. Paste your existing LEAGUE_MAP into this file.");
  process.exit(1);
}

/** =================== HELPERS =================== */
// Optional env overrides (still supported, but NOT required)
const ENV_YEARS = process.env.LEADERBOARD_YEARS
  ? process.env.LEADERBOARD_YEARS.split(",").map(s => s.trim()).filter(Boolean)
  : null;

const ENV_USE_CACHED_PLAYERS = process.env.USE_CACHED_PLAYERS;

// Detect CI (GitHub Actions sets GITHUB_ACTIONS=true automatically)
const IS_CI =
  process.env.GITHUB_ACTIONS === "true" ||
  process.env.CI === "true";

// ---- Optional local upload to R2 (prompted in interactive mode) ------------
// Uses the same env vars as script/buildleaderboards.mjs:
// - R2_ACCOUNT_ID
// - R2_ACCESS_KEY_ID
// - R2_SECRET_ACCESS_KEY
// - ADMIN_BUCKET
// Upload prefix: data/leaderboards/
function mustEnv(name) {
  const v = process.env[name];
  if (!v) throw new Error(`Missing required env var for R2 upload: ${name}`);
  return v;
}

function makeR2Client() {
  const accountId = mustEnv("R2_ACCOUNT_ID");
  const accessKeyId = mustEnv("R2_ACCESS_KEY_ID");
  const secretAccessKey = mustEnv("R2_SECRET_ACCESS_KEY");
  return new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
  });
}

function listLeaderboardOutputFiles(selectedYears) {
  // Only upload the public artifacts (not the Sleeper player DB cache).
  const years = new Set((selectedYears || []).map(String));
  const out = [];
  if (!fs.existsSync(BACKUP_DIR)) return out;

  for (const f of fs.readdirSync(BACKUP_DIR)) {
    if (f === path.basename(PLAYER_FILE)) continue; // sleeper_players.json
    // leaderboards_YYYY.json, weekly_manifest_YYYY.json, weekly_rosters_YYYY_partN.json
    const m = f.match(/^(leaderboards|player_records|weekly_manifest|weekly_rosters)_(\d{4})(?:_part\d+)?\.json$/);
    if (!m) continue;
    const y = m[2];
    if (!years.has(String(y))) continue;
    out.push(path.join(BACKUP_DIR, f));
  }
  // deterministic order
  out.sort((a, b) => a.localeCompare(b));
  return out;
}

async function uploadFilesToR2(selectedYears) {
  const bucket = mustEnv("ADMIN_BUCKET");
  const s3 = makeR2Client();
  const files = listLeaderboardOutputFiles(selectedYears);

  if (!files.length) {
    console.log("ℹ️  No leaderboard output files found to upload.");
    return;
  }

  console.log(`\n☁️  Uploading ${files.length} file(s) to R2 bucket "${bucket}"…`);
  const putLimit = pLimit(CONCURRENCY);

  await Promise.all(
    files.map((localPath) =>
      putLimit(async () => {
        const rel = path.basename(localPath); // files are directly under /auto
        const key = `data/leaderboards/${rel}`;
        const body = fs.readFileSync(localPath);
        console.log(`PUT r2://${bucket}/${key}`);
        await s3.send(
          new PutObjectCommand({
            Bucket: bucket,
            Key: key,
            Body: body,
            ContentType: "application/json; charset=utf-8",
          })
        );
      })
    )
  );

  console.log("✅ Upload complete.");
}


// ---- BEST BALL HELPERS -------------------------------------------------
const normId = (x) => (x == null ? null : String(x).trim());

function playerPos(playersDB, id) {
  const p = playersDB[id] || {};
  // Sleeper usually has both; position is fine
  return String(p.position || (p.fantasy_positions && p.fantasy_positions[0]) || '').toUpperCase();
}

function eligibleForBestBallSlot(pos, slot) {
  const p = String(pos || "").toUpperCase();
  const s = String(slot || "").toUpperCase();
  if (s === p) return true;
  if (s === "FLEX" || s === "RB_WR_TE_FLEX") return ["RB", "WR", "TE"].includes(p);
  if (s === "WR_RB_FLEX") return ["WR", "RB"].includes(p);
  if (s === "REC_FLEX" || s === "WR_TE_FLEX") return ["WR", "TE"].includes(p);
  if (s === "SUPER_FLEX") return ["QB", "RB", "WR", "TE"].includes(p);
  if (s === "IDP_FLEX") return ["DL", "DE", "DT", "LB", "DB", "CB", "S"].includes(p);
  return false;
}

function computeBestBallLineup(players_points = {}, playersDB, rosterPositions = []) {
  // Build candidate list from all players that scored (0 allowed; we’ll sort anyway)
  const entries = Object.entries(players_points).map(([rawId, pts]) => {
    const id = normId(rawId);
    const pos = playerPos(playersDB, id);
    return {
      id,
      name: (playersDB[id]?.full_name) || id,
      pos,
      team: playersDB[id]?.team || "FA",
      points: Number(pts ?? 0),
    };
  });

  const picked = new Set();
  const starters = [];

  const ignoredSlots = new Set(["BN", "IR", "TAXI"]);
  const lineupSlots = (Array.isArray(rosterPositions) ? rosterPositions : [])
    .map((slot, index) => ({ slot: String(slot || "").toUpperCase(), index }))
    .filter(({ slot }) => slot && !ignoredSlots.has(slot))
    // Fill restrictive slots before flexible ones so FLEX/SUPER_FLEX cannot
    // consume a player needed by a position-only slot.
    .sort((a, b) => {
      const eligibleCount = (slot) => entries.filter((e) => eligibleForBestBallSlot(e.pos, slot)).length;
      return eligibleCount(a.slot) - eligibleCount(b.slot) || a.index - b.index;
    });

  for (const { slot } of lineupSlots) {
    const best = entries
      .filter((e) => e.id && !picked.has(e.id) && eligibleForBestBallSlot(e.pos, slot))
      .sort((a, b) => b.points - a.points)[0];
    if (!best) continue;
    picked.add(best.id);
    starters.push({ ...best, slot });
  }

  // Bench = everything not picked
  const bench = entries
    .filter(e => e.id && !picked.has(e.id))
    .map(e => ({ id: e.id, name: e.name, points: e.points, pos: e.pos, team: e.team }));

  // Order starters nicely
  const slotOrder = new Map(lineupSlots.map(({ slot }, index) => [slot, index]));
  starters.sort((a,b) => (slotOrder.get(a.slot) ?? 999) - (slotOrder.get(b.slot) ?? 999) || (b.points-a.points));

  return {
    starters: starters.map(e => ({ id:e.id, name:e.name, points:e.points, pos:e.pos, team:e.team, slot:e.slot })),
    bench,
    total: Number(starters.reduce((s,e)=> s + Number(e.points||0), 0).toFixed(2)),
  };
}

// Always minify exactly how we measure size
const stringifyMin = (obj) => JSON.stringify(obj);
const sizeOf       = (obj) => Buffer.byteLength(stringifyMin(obj), "utf8");

function writeJSONMin(file, obj) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, stringifyMin(obj));
}

function readJSONSafe(file, fallback = null) {
  try { return JSON.parse(fs.readFileSync(file, "utf-8")); }
  catch { return fallback; }
}

async function fetchWithRetry(url, retries = RETRIES) {
  for (let i = 0; i < retries; i++) {
    try { return (await axiosInstance.get(url)).data; }
    catch (err) {
      if (i === retries - 1) throw err;
      const status = err?.response?.status;
      const retryAfter = Number(err?.response?.headers?.["retry-after"]);
      const backoffMs = Number.isFinite(retryAfter) && retryAfter > 0
        ? retryAfter * 1_000
        : Math.min(15_000, 750 * (2 ** i)) + Math.floor(Math.random() * 250);
      console.warn(
        `Sleeper request failed${status ? ` (${status})` : ""}; retry ${i + 1}/${retries - 1} in ${backoffMs}ms: ${url}`
      );
      await new Promise(res => setTimeout(res, backoffMs));
    }
  }
}

function findLatestWeek(matchupsByWeek) {
  const weeks = Object.keys(matchupsByWeek).map(Number);
  return weeks.length ? Math.max(...weeks) : null;
}

function mergeDeep(target, src) {
  if (typeof target !== "object" || target === null) return src;
  if (typeof src !== "object" || src === null) return target;
  const out = { ...target };
  for (const [k, v] of Object.entries(src)) {
    out[k] = k in out ? mergeDeep(out[k], v) : v;
  }
  return out;
}

// ============== Stable division/league sorting for manifests ==============
// Ensures downstream UIs get consistent ordering without doing extra work at runtime.
// Patterns:
// - Big Game: D8L1 or (D9L12) (parens optional)
// - Mini Leagues: 101-110, 201-210, ... (hundreds digit => division, remainder => league)
// - Redraft: #1, #2, ...
function leagueSortKey(leagueName) {
  const s = String(leagueName || "").trim();

  // Big Game: match D#L# anywhere in the string (names often have prefixes/suffixes).
  // Examples: "D12L1", "(D9L12)", "The Boys (D12L1)", "D12L1 - The Boys".
  let m = s.match(/\bD\s*(\d+)\s*L\s*(\d+)\b/i);
  if (m) {
    return { kind: 0, a: Number(m[1]) || 0, b: Number(m[2]) || 0, t: s.toLowerCase() };
  }

  // Mini Leagues: 101, 210, 305, ...
  m = s.match(/^(\d{3})\b/);
  if (m) {
    const n = Number(m[1]);
    if (Number.isFinite(n)) {
      const div = Math.floor(n / 100);
      const lg = n % 100;
      return { kind: 1, a: div, b: lg, t: s.toLowerCase() };
    }
  }

  // Redraft: match "#12" anywhere.
  m = s.match(/#\s*(\d+)\b/);
  if (m) {
    return { kind: 2, a: Number(m[1]) || 0, b: 0, t: s.toLowerCase() };
  }

  // Some league names use "11/20" style (sort by the leading number).
  // We match both suffix and in-string forms to avoid lexicographic fallbacks (1,10,11,12...).
  m = s.match(/(\d+)\s*\/\s*(\d+)\b/);
  if (m) {
    return { kind: 2, a: Number(m[1]) || 0, b: 0, t: s.toLowerCase() };
  }

  // Plain numeric prefix
  m = s.match(/^\s*(\d+)\b/);
  if (m) {
    return { kind: 2, a: Number(m[1]) || 0, b: 0, t: s.toLowerCase() };
  }

  // Fallback alphabetical
  return { kind: 9, a: 0, b: 0, t: s.toLowerCase() };
}

function divisionSortKey(divisionName, leagueNames = []) {
  const name = String(divisionName || "").trim();

  // Mini Leagues: "Division 400s" => 4, "Division 100s" => 1, etc.
  let m = name.match(/\bDivision\s+(\d{3})s\b/i);
  if (m) {
    const n = Number(m[1]);
    if (Number.isFinite(n)) return { kind: 1, a: Math.floor(n / 100), t: name.toLowerCase() };
  }

  // Big Game (and anything else): derive from the league names inside the division.
  // We take the smallest (kind,a,b) key we can find among the division's leagues.
  let best = null;
  for (const ln of Array.isArray(leagueNames) ? leagueNames : []) {
    const k = leagueSortKey(ln);
    if (!best) {
      best = k;
      continue;
    }
    if (k.kind !== best.kind) {
      if (k.kind < best.kind) best = k;
      continue;
    }
    if (k.a !== best.a) {
      if (k.a < best.a) best = k;
      continue;
    }
    if (k.b !== best.b) {
      if (k.b < best.b) best = k;
      continue;
    }
  }

  if (best) return { kind: best.kind, a: best.a, t: name.toLowerCase() };
  return { kind: 9, a: 0, t: name.toLowerCase() };
}

function sortDivisionNames(category, divisionNames, leagueNamesByDivision) {
  const divs = (divisionNames || []).slice();
  divs.sort((a, b) => {
    const ka = divisionSortKey(a, leagueNamesByDivision?.[a]);
    const kb = divisionSortKey(b, leagueNamesByDivision?.[b]);
    // For Big Game, division order should be based on D# (i.e., kind 0 key from leagues).
    // For Mini, division order should be 100s, 200s, 300s, 400s (handled above).
    if (ka.kind !== kb.kind) return ka.kind - kb.kind;
    if (ka.a !== kb.a) return ka.a - kb.a;
    return ka.t.localeCompare(kb.t);
  });
  return divs;
}

function sortLeagueNamesInDivisions(leagueNamesByDivision) {
  for (const div of Object.keys(leagueNamesByDivision || {})) {
    const arr = Array.isArray(leagueNamesByDivision[div]) ? leagueNamesByDivision[div] : [];
    arr.sort((a, b) => {
      const ka = leagueSortKey(a);
      const kb = leagueSortKey(b);
      if (ka.kind !== kb.kind) return ka.kind - kb.kind;
      if (ka.a !== kb.a) return ka.a - kb.a;
      if (ka.b !== kb.b) return ka.b - kb.b;
      return ka.t.localeCompare(kb.t);
    });
    leagueNamesByDivision[div] = arr;
  }
  return leagueNamesByDivision;
}

/** ============== Sleeper players DB ============== */
async function getSleeperPlayers(useCached) {
  if (useCached && fs.existsSync(PLAYER_FILE)) {
    console.log("📦 Using cached Sleeper players:", PLAYER_FILE);
    return readJSONSafe(PLAYER_FILE, {});
  }
  console.log("⬇️  Fetching Sleeper player DB...");
  const data = await fetchWithRetry("https://api.sleeper.app/v1/players/nfl");
  writeJSONMin(PLAYER_FILE, data);
  return data;
}

function safeOwnerName(name) {
  return String(name || "").trim();
}

function uniqueNames(values) {
  return Array.from(
    new Set((Array.isArray(values) ? values : []).map(safeOwnerName).filter(Boolean))
  );
}

function inferDynastyDraftType(category, draftDetails) {
  if (category !== "dynasty") return null;

  const rounds = Number(draftDetails?.settings?.rounds || draftDetails?.rounds || 0);
  if (rounds > 0 && rounds <= 10) {
    return "rookie";
  }

  return "veteran";
}

function getDraftStatusRank(status) {
  const normalized = safeOwnerName(status).toLowerCase();
  if (normalized === "drafting" || normalized === "paused") return 4;
  if (normalized === "pre_draft") return 3;
  if (normalized === "complete") return 2;
  return 1;
}

function getDraftSortTimestamp(draft) {
  const candidates = [
    draft?.start_time,
    draft?.created,
    draft?.created_at,
    draft?.scheduled_start_time,
    draft?.last_picked,
  ];

  for (const value of candidates) {
    const num = Number(value || 0);
    if (Number.isFinite(num) && num > 0) return num;
  }

  return 0;
}

function selectPrimaryDraftDetails(category, draftDetailsList, preferredDynastyType = null) {
  const candidates = (Array.isArray(draftDetailsList) ? draftDetailsList : [])
    .filter((draft) => draft && typeof draft === "object")
    .filter((draft) =>
      !preferredDynastyType || category !== "dynasty" || inferDynastyDraftType(category, draft) === preferredDynastyType
    );
  if (!candidates.length) return null;

  return [...candidates].sort((a, b) => {
    const statusDiff = getDraftStatusRank(b?.status) - getDraftStatusRank(a?.status);
    if (statusDiff !== 0) return statusDiff;

    const timeDiff = getDraftSortTimestamp(b) - getDraftSortTimestamp(a);
    if (timeDiff !== 0) return timeDiff;

    if (category === "dynasty") {
      const typeA = inferDynastyDraftType(category, a);
      const typeB = inferDynastyDraftType(category, b);
      if (typeA !== typeB) return String(typeA || "").localeCompare(String(typeB || ""));
    }

    return safeOwnerName(b?.draft_id).localeCompare(safeOwnerName(a?.draft_id));
  })[0];
}

function buildDynastyDraftTypeBreakdown(leagueSummaries) {
  const buckets = {
    veteran: {
      key: "veteran",
      name: "Veteran",
      draftedTeams: 0,
      totalLeagues: 0,
      draftedLeagues: 0,
      draftedOwnerNames: new Set(),
      filledOwnerNames: new Set(),
      totalRosterSlots: 0,
    },
    rookie: {
      key: "rookie",
      name: "Rookie",
      draftedTeams: 0,
      totalLeagues: 0,
      draftedLeagues: 0,
      draftedOwnerNames: new Set(),
      filledOwnerNames: new Set(),
      totalRosterSlots: 0,
    },
  };

  for (const league of Array.isArray(leagueSummaries) ? leagueSummaries : []) {
    const veteranCycle = league?.dynastyVeteran;
    const rookieCycle = league?.dynastyRookie;

    if (veteranCycle?.exists) {
      const bucket = buckets.veteran;
      bucket.totalLeagues += 1;
      bucket.totalRosterSlots += Number(veteranCycle?.totalTeams || 0);
      bucket.draftedTeams += Number(veteranCycle?.draftedTeams || 0);
      if (Number(veteranCycle?.draftedTeams || 0) > 0) bucket.draftedLeagues += 1;
      uniqueNames(veteranCycle?.draftedOwnerIds || veteranCycle?.draftedOwnerNames).forEach((id) => bucket.draftedOwnerNames.add(id));
      uniqueNames(veteranCycle?.filledOwnerIds || veteranCycle?.filledOwnerNames).forEach((id) => bucket.filledOwnerNames.add(id));
    }

    if (rookieCycle?.exists) {
      const bucket = buckets.rookie;
      bucket.totalLeagues += 1;
      bucket.totalRosterSlots += Number(rookieCycle?.totalTeams || 0);
      bucket.draftedTeams += Number(rookieCycle?.draftedTeams || 0);
      if (Number(rookieCycle?.draftedTeams || 0) > 0) bucket.draftedLeagues += 1;
      uniqueNames(rookieCycle?.draftedOwnerIds || rookieCycle?.draftedOwnerNames).forEach((id) => bucket.draftedOwnerNames.add(id));
      uniqueNames(rookieCycle?.filledOwnerIds || rookieCycle?.filledOwnerNames).forEach((id) => bucket.filledOwnerNames.add(id));
    }
  }

  return Object.fromEntries(
    Object.entries(buckets).map(([key, bucket]) => [
      key,
      {
        key,
        name: bucket.name,
        draftedTeams: bucket.draftedTeams,
        draftedUniqueOwners: bucket.draftedOwnerNames.size,
        uniqueOwnersOnceDrafted: bucket.filledOwnerNames.size,
        totalLeagues: bucket.totalLeagues,
        draftedLeagues: bucket.draftedLeagues,
        totalRosterSlots: bucket.totalRosterSlots,
      },
    ])
  );
}

function countLeaguesInDivisions(divisions) {
  return Object.values(divisions || {}).reduce(
    (sum, leagues) => sum + (Array.isArray(leagues) ? leagues.length : 0),
    0
  );
}

function buildTopOwners(rows, limit = 5) {
  const map = new Map();

  for (const row of Array.isArray(rows) ? rows : []) {
    const ownerName = safeOwnerName(row?.ownerName);
    if (!ownerName) continue;

    const current = map.get(ownerName) || {
      ownerName,
      teamCount: 0,
      combinedTotal: 0,
      bestTeamTotal: 0,
      leagues: new Set(),
    };

    const total = Number(row?.total || 0);
    current.teamCount += 1;
    current.combinedTotal += total;
    current.bestTeamTotal = Math.max(current.bestTeamTotal, total);

    const leagueName = safeOwnerName(row?.leagueName);
    if (leagueName) current.leagues.add(leagueName);

    map.set(ownerName, current);
  }

  return Array.from(map.values())
    .map((entry) => ({
      ownerName: entry.ownerName,
      teamCount: entry.teamCount,
      leagueCount: entry.leagues.size,
      combinedTotal: Number(entry.combinedTotal.toFixed(2)),
      averageTotal: Number((entry.combinedTotal / Math.max(1, entry.teamCount)).toFixed(2)),
      bestTeamTotal: Number(entry.bestTeamTotal.toFixed(2)),
    }))
    .sort(
      (a, b) =>
        Number(b.averageTotal || 0) - Number(a.averageTotal || 0) ||
        Number(b.teamCount || 0) - Number(a.teamCount || 0) ||
        Number(b.combinedTotal || 0) - Number(a.combinedTotal || 0) ||
        a.ownerName.localeCompare(b.ownerName)
    )
    .slice(0, limit);
}

function buildTopOwnersFromEntries(entries, draftedRows, limit = 10) {
  const draftedMap = new Map();

  for (const row of Array.isArray(draftedRows) ? draftedRows : []) {
    const ownerName = safeOwnerName(row?.ownerName);
    if (!ownerName) continue;

    const current = draftedMap.get(ownerName) || {
      draftedTeamCount: 0,
      combinedTotal: 0,
      bestTeamTotal: 0,
    };

    const total = Number(row?.total || 0);
    current.draftedTeamCount += 1;
    current.combinedTotal += total;
    current.bestTeamTotal = Math.max(current.bestTeamTotal, total);
    draftedMap.set(ownerName, current);
  }

  const map = new Map();
  for (const entry of Array.isArray(entries) ? entries : []) {
    const ownerName = safeOwnerName(entry?.ownerName);
    if (!ownerName) continue;

    const current = map.get(ownerName) || {
      ownerName,
      teamCount: 0,
      leagueCountSet: new Set(),
      preDraftTeamCount: 0,
      draftingTeamCount: 0,
      draftedTeamCount: 0,
      combinedTotal: 0,
      bestTeamTotal: 0,
    };

    current.teamCount += 1;
    const leagueName = safeOwnerName(entry?.leagueName);
    if (leagueName) current.leagueCountSet.add(leagueName);

    const stage = safeOwnerName(entry?.stage).toLowerCase();
    if (stage === "pre_draft") current.preDraftTeamCount += 1;
    else if (stage === "drafting") current.draftingTeamCount += 1;
    else current.draftedTeamCount += 1;

    map.set(ownerName, current);
  }

  return Array.from(map.values())
    .map((entry) => {
      const drafted = draftedMap.get(entry.ownerName) || {
        draftedTeamCount: entry.draftedTeamCount,
        combinedTotal: 0,
        bestTeamTotal: 0,
      };
      const draftedTeams = Number(drafted.draftedTeamCount || 0);
      const averageTotal =
        draftedTeams > 0 ? Number((Number(drafted.combinedTotal || 0) / draftedTeams).toFixed(2)) : null;

      return {
        ownerName: entry.ownerName,
        teamCount: entry.teamCount,
        leagueCount: entry.leagueCountSet.size,
        preDraftTeamCount: entry.preDraftTeamCount,
        draftingTeamCount: entry.draftingTeamCount,
        draftedTeamCount: draftedTeams,
        hasPointData: draftedTeams > 0,
        combinedTotal: Number(Number(drafted.combinedTotal || 0).toFixed(2)),
        averageTotal,
        bestTeamTotal: Number(Number(drafted.bestTeamTotal || 0).toFixed(2)),
      };
    })
    .sort(
      (a, b) =>
        Number(b.teamCount || 0) - Number(a.teamCount || 0) ||
        Number(b.draftedTeamCount || 0) - Number(a.draftedTeamCount || 0) ||
        Number(b.averageTotal || 0) - Number(a.averageTotal || 0) ||
        a.ownerName.localeCompare(b.ownerName)
    )
    .slice(0, limit);
}

function buildCategorySummary({ category, details, owners, leagueSummaries }) {
  const draftedOwnerIds = uniqueNames((owners || []).map((owner) => owner?.ownerId || owner?.ownerName));
  const filledOwnerIds = uniqueNames(
    (leagueSummaries || []).flatMap((league) => league?.filledOwnerIds || league?.filledOwnerNames || [])
  );
  const ownerEntries = (leagueSummaries || []).flatMap((league) => league?.ownerEntries || []);

  const draftedTeams = Array.isArray(owners) ? owners.length : 0;
  const filledTeams = (leagueSummaries || []).reduce(
    (sum, league) => sum + Number(league?.filledTeams || 0),
    0
  );
  const preDraftTeams = (leagueSummaries || []).reduce(
    (sum, league) => sum + Number(league?.preDraftTeams || 0),
    0
  );
  const draftingTeams = (leagueSummaries || []).reduce(
    (sum, league) => sum + Number(league?.draftingTeams || 0),
    0
  );
  const openDraftSlots = (leagueSummaries || []).reduce(
    (sum, league) => sum + Number(league?.openDraftSlots || 0),
    0
  );
  const totalRosterSlots = (leagueSummaries || []).reduce(
    (sum, league) => sum + Number(league?.totalRosterSlots || 0),
    0
  );
  const leaguesTracked = Array.isArray(leagueSummaries)
    ? leagueSummaries.length
    : countLeaguesInDivisions(details?.divisions);
  const draftedLeagues = (leagueSummaries || []).filter(
    (league) => Number(league?.draftedTeams || 0) > 0
  ).length;
  const preDraftLeagues = (leagueSummaries || []).filter(
    (league) => Number(league?.preDraftTeams || 0) > 0
  ).length;
  const draftingLeagues = (leagueSummaries || []).filter(
    (league) => Number(league?.draftingTeams || 0) > 0
  ).length;
  const activeDraftLeagues = (leagueSummaries || []).filter(
    (league) => Number(league?.preDraftTeams || 0) > 0 || Number(league?.draftingTeams || 0) > 0
  ).length;

  return {
    key: category,
    name: details?.name || category,
    draftedTeams,
    draftedUniqueOwners: draftedOwnerIds.length,
    filledTeams,
    uniqueOwnersOnceDrafted: filledOwnerIds.length,
    preDraftTeams,
    draftingTeams,
    openDraftSlots,
    totalRosterSlots,
    totalLeagues: leaguesTracked,
    draftedLeagues,
    preDraftLeagues,
    draftingLeagues,
    activeDraftLeagues,
    topOwners: buildTopOwnersFromEntries(ownerEntries, owners, 10),
    draftTypeBreakdown: category === "dynasty" ? buildDynastyDraftTypeBreakdown(leagueSummaries) : null,
  };
}

/** ============== Per-league processing ============== */
let completed = 0;
function logProgress(totalLeagues, msg) {
  completed++;
  console.log(`[${completed}/${totalLeagues}] ${msg}`);
}

async function processLeague(leagueId, division, playersDB, totalLeagues, category) {
  const baseUrl = `https://api.sleeper.app/v1/league/${leagueId}`;
  const leagueInfo = await fetchWithRetry(baseUrl);
  const leagueName = leagueInfo.name;
  const isBestBall = Number(leagueInfo?.settings?.best_ball || 0) === 1;
  const rosterPositions = Array.isArray(leagueInfo?.roster_positions) ? leagueInfo.roster_positions : [];
  const valueFormat = tradeValueFormatForRosterPositions(rosterPositions);
  logProgress(totalLeagues, `Processing ${leagueName} (${division})`);

  const users   = await fetchWithRetry(`${baseUrl}/users`);
  const rosters = await fetchWithRetry(`${baseUrl}/rosters`);
  const userMap = {};
  const userDetails = {};
  users.forEach((u) => {
    userMap[u.user_id] = u.display_name;
    userDetails[u.user_id] = {
      username: u.username || u.display_name || "",
      teamName: u?.metadata?.team_name || u.display_name || "",
      avatar: u.avatar || "",
    };
  });
  const rosterMap = {};
  rosters.forEach(r => (rosterMap[r.roster_id] = r.owner_id));
  const rosterByOwner = new Map(
    rosters.filter((r) => r?.owner_id).map((r) => [String(r.owner_id), r])
  );

  const drafts = await fetchWithRetry(`${baseUrl}/drafts`);
  const draftDetailsList = await Promise.all(
    (Array.isArray(drafts) ? drafts : []).map((draft) =>
      draft?.draft_id ? fetchWithRetry(`https://api.sleeper.app/v1/draft/${draft.draft_id}`) : null
    )
  );
  const draftDetails = selectPrimaryDraftDetails(category, draftDetailsList) || drafts?.[0] || null;
  const veteranDraftDetails =
    category === "dynasty" ? selectPrimaryDraftDetails(category, draftDetailsList, "veteran") : null;
  const rookieDraftDetails =
    category === "dynasty" ? selectPrimaryDraftDetails(category, draftDetailsList, "rookie") : null;
  const draftSlotMap = {};
  draftDetails?.draft_order &&
    Object.entries(draftDetails.draft_order).forEach(([userId, slot]) => (draftSlotMap[userId] = slot));

  // Load all available weeks
  const matchupsByWeek = {};
  for (let week = 1; week <= MAX_WEEKS; week++) {
    const matchups = await fetchWithRetry(`${baseUrl}/matchups/${week}`);
    if (!matchups || !matchups.length) break;
    matchupsByWeek[week] = matchups;
  }

  const owners = [];
  const weeklyRosters = {};
  const lastNonZeroWeekByOwner = {};

  // Helper for non-best-ball modes: consistent starter points fallback
  const starterPts = (m, i) => {
    const id = normId((m.starters || [])[i]);
    const sp = m.starters_points?.[i];
    const fallback = id ? m.players_points?.[id] : 0;
    return Number(sp ?? fallback ?? 0);
  };

  // Build weekly rosters
  for (const [weekStr, matchups] of Object.entries(matchupsByWeek)) {
    const week = Number(weekStr);
    weeklyRosters[week] = [];

    matchups.forEach(m => {
      const ownerId = rosterMap[m.roster_id];
      if (!ownerId) return;
      const ownerName = userMap[ownerId];

      let starters, bench, weekTotal;

      if (isBestBall) {
        const bb = computeBestBallLineup(m.players_points || {}, playersDB, rosterPositions);
        starters = bb.starters;
        bench = bb.bench;
        weekTotal = bb.total;
      } else {
        // Classic: take Sleeper "starters" with fallback to players_points, bench = rest
        const starterIds = new Set((m.starters || []).map(normId).filter(Boolean));
        starters = (m.starters || [])
          .map((raw, i) => {
            const id = normId(raw);
            if (!id) return null;
            const points = starterPts(m, i);
            return {
              id,
              name: (playersDB[id]?.full_name) || id,
              points,
              pos: playersDB[id]?.position || playersDB[id]?.fantasy_positions?.[0] || "",
              team: playersDB[id]?.team || "FA",
              slot: rosterPositions?.[i] || playersDB[id]?.position || "",
            };
          })
          .filter(Boolean);

        bench = Object.entries(m.players_points || {})
          .map(([pid, pts]) => [normId(pid), Number(pts ?? 0)])
          .filter(([pid]) => pid && !starterIds.has(pid))
          .map(([pid, pts]) => ({
            id: pid,
            name: (playersDB[pid]?.full_name) || pid,
            points: pts,
            pos: playersDB[pid]?.position || playersDB[pid]?.fantasy_positions?.[0] || "",
            team: playersDB[pid]?.team || "FA",
          }));

        weekTotal = Number(starters.reduce((s,p)=> s + Number(p.points||0), 0).toFixed(2));
      }

      weeklyRosters[week].push({
        ownerId,
        ownerName,
        rosterId: String(m.roster_id),
        matchupId: m.matchup_id ?? null,
        starters,
        bench,
      });

      if (weekTotal > 0) {
        if (!lastNonZeroWeekByOwner[ownerId] || week > lastNonZeroWeekByOwner[ownerId]) {
          lastNonZeroWeekByOwner[ownerId] = week;
        }
      }
    });
  }

  // Build owners + weekly totals map
  Object.keys(matchupsByWeek).forEach(weekStr => {
    const week = Number(weekStr);
    matchupsByWeek[week].forEach(m => {
      const ownerId = rosterMap[m.roster_id];
      if (!ownerId) return;
      const ownerName = userMap[ownerId];

      let pts;
      if (isBestBall) {
        const bb = computeBestBallLineup(m.players_points || {}, playersDB, rosterPositions);
        pts = bb.total;
      } else {
        pts = (m.starters || []).reduce((sum, _, i) => sum + starterPts(m, i), 0);
      }

      let existing = owners.find(o => o.ownerId === ownerId);
      if (!existing) {
        existing = {
          ownerId,
          ownerName,
          rosterId: String(m.roster_id),
          leagueId: String(leagueId),
          username: userDetails[ownerId]?.username || ownerName,
          teamName: userDetails[ownerId]?.teamName || ownerName,
          avatar: userDetails[ownerId]?.avatar || "",
          leagueName,
          division,
          valueFormat,
          draftSlot: draftSlotMap[ownerId] || null,
          weekly: {},
          total: 0,
        };
        owners.push(existing);
      }
      existing.weekly[week] = Number(pts.toFixed(2));
    });
  });

  // ✅ Always compute season total from the sum of weekly points (keeps data fresh between Sleeper rollups)
  owners.forEach(o => {
    const weeklySum = Object.values(o.weekly || {}).reduce((a, b) => a + Number(b || 0), 0);
    o.total = Number(weeklySum.toFixed(2));
  });

  // Keep official standings and a split median record in the compact leaderboard
  // payload so season-style cards do not need another Sleeper request.
  const usesMedian = Number(leagueInfo?.settings?.league_average_match || 0) === 1;
  const isEliminationFormat = category === "highlander" || category === "gauntlet";
  owners.forEach((owner) => {
    const sleeperRoster = rosterByOwner.get(String(owner.ownerId));
    const sleeperWins = Number(sleeperRoster?.settings?.wins || 0);
    const sleeperLosses = Number(sleeperRoster?.settings?.losses || 0);
    const sleeperTies = Number(sleeperRoster?.settings?.ties || 0);
    const completedWeeks = Math.floor((sleeperWins + sleeperLosses + sleeperTies) / (usesMedian ? 2 : 1));
    const countedThroughWeek = isEliminationFormat ? Number(lastNonZeroWeekByOwner[owner.ownerId] || 0) : completedWeeks;
    const split = { h2hWins: 0, h2hLosses: 0, h2hTies: 0, medianWins: 0, medianLosses: 0, medianTies: 0 };

    for (let week = 1; week <= countedThroughWeek; week += 1) {
      const rows = matchupsByWeek[week] || [];
      const ownRow = rows.find((row) => String(row.roster_id) === String(owner.rosterId));
      const opponentRow = ownRow?.matchup_id == null ? null : rows.find(
        (row) => String(row.roster_id) !== String(owner.rosterId) && String(row.matchup_id) === String(ownRow.matchup_id)
      );
      const ownScore = Number(owner.weekly?.[week] || 0);
      const opponentOwnerId = opponentRow ? rosterMap[opponentRow.roster_id] : null;
      const opponentOwner = opponentOwnerId ? owners.find((item) => String(item.ownerId) === String(opponentOwnerId)) : null;
      const opponentScore = Number(opponentOwner?.weekly?.[week] || 0);
      if (opponentRow) {
        if (ownScore > opponentScore) split.h2hWins += 1;
        else if (ownScore < opponentScore) split.h2hLosses += 1;
        else split.h2hTies += 1;
      }

      if (usesMedian) {
        const scores = owners.map((item) => Number(item.weekly?.[week] || 0)).sort((a, b) => a - b);
        const middle = Math.floor(scores.length / 2);
        const median = scores.length % 2 ? scores[middle] : (scores[middle - 1] + scores[middle]) / 2;
        if (ownScore > median) split.medianWins += 1;
        else if (ownScore < median) split.medianLosses += 1;
        else split.medianTies += 1;
      }
    }

    const wins = isEliminationFormat ? split.h2hWins + split.medianWins : sleeperWins;
    const losses = isEliminationFormat ? split.h2hLosses + split.medianLosses : sleeperLosses;
    const ties = isEliminationFormat ? split.h2hTies + split.medianTies : sleeperTies;
    owner.record = { wins, losses, ties, usesMedian, adjustedForElimination: isEliminationFormat, countedThroughWeek, ...split };
  });

  [...owners]
    .sort((a, b) =>
      Number(b.record?.wins || 0) - Number(a.record?.wins || 0) ||
      Number(b.record?.ties || 0) - Number(a.record?.ties || 0) ||
      Number(b.total || 0) - Number(a.total || 0) ||
      Number(a.record?.losses || 0) - Number(b.record?.losses || 0)
    )
    .forEach((owner, index) => {
      owner.leaguePlace = index + 1;
      owner.leagueSize = owners.length;
    });

  // Small, leaderboard-level matchup summaries power "My Ballsville" without
  // downloading the much larger weekly roster-detail files.
  const latestScoringWeek = Object.keys(matchupsByWeek)
    .map(Number)
    .filter((week) => owners.some((owner) => Number(owner.weekly?.[week] || 0) !== 0))
    .sort((a, b) => b - a)[0] || null;
  if (latestScoringWeek) {
    const ownerById = new Map(owners.map((owner) => [String(owner.ownerId), owner]));
    const rows = matchupsByWeek[latestScoringWeek] || [];
    for (const matchup of rows) {
      const ownerId = rosterMap[matchup.roster_id];
      const owner = ownerById.get(String(ownerId));
      if (!owner) continue;
      const opponentMatchup = matchup.matchup_id == null
        ? null
        : rows.find(
            (row) =>
              String(row.roster_id) !== String(matchup.roster_id) &&
              String(row.matchup_id) === String(matchup.matchup_id),
          );
      const opponentOwnerId = opponentMatchup ? rosterMap[opponentMatchup.roster_id] : null;
      const opponent = opponentOwnerId ? ownerById.get(String(opponentOwnerId)) : null;
      owner.latestMatchup = {
        week: latestScoringWeek,
        teamScore: Number(owner.weekly?.[latestScoringWeek] || 0),
        opponentOwnerId: opponent ? String(opponent.ownerId) : "",
        opponentRosterId: opponent ? String(opponent.rosterId) : "",
        opponentName: opponent?.ownerName || "",
        opponentAvatar: opponent?.avatar || "",
        opponentScore: opponent ? Number(opponent.weekly?.[latestScoringWeek] || 0) : null,
      };
    }
  }

  // latestRoster per owner (for modal) = latest *non-zero* week (fallback: latest with data)
  const latestWeekWithData = Object.keys(matchupsByWeek).map(Number).sort((a,b)=>b-a)[0] || null;

  owners.forEach(owner => {
    const targetWeek = lastNonZeroWeekByOwner[owner.ownerId] ?? latestWeekWithData;
    if (!targetWeek) return;

    const m = (matchupsByWeek[targetWeek] || [])
      .find(mm => rosterMap[mm.roster_id] === owner.ownerId);
    if (!m) return;

    let starters, bench;
    if (isBestBall) {
      const bb = computeBestBallLineup(m.players_points || {}, playersDB, rosterPositions);
      starters = bb.starters;
      bench = bb.bench;
    } else {
      const starterIds = new Set((m.starters || []).map(normId).filter(Boolean));
      starters = (m.starters || [])
        .map((raw, i) => {
          const id = normId(raw);
          if (!id) return null;
          const points = starterPts(m, i);
          return { id, name: (playersDB[id]?.full_name) || id, points };
        })
        .filter(Boolean);
      bench = Object.entries(m.players_points || {})
        .map(([pid, pts]) => [normId(pid), Number(pts ?? 0)])
        .filter(([pid]) => pid && !starterIds.has(pid))
        .map(([pid, pts]) => ({ id: pid, name: (playersDB[pid]?.full_name) || pid, points: pts }));
    }

    owner.latestRoster = { week: targetWeek, starters, bench };
  });

  const totalRosterSlots = Number(leagueInfo?.total_rosters) || rosters.length || 0;
  const filledOwnerIds = Array.from(
    new Set(
      (Array.isArray(rosters) ? rosters : [])
        .map((roster) => safeOwnerName(roster?.owner_id))
        .filter(Boolean)
    )
  );
  const filledOwnerNames = uniqueNames(
    filledOwnerIds.map((ownerId) => userMap[ownerId] || ownerId)
  );
  const draftedTeams = owners.length;
  const draftedOwnerIds = uniqueNames(owners.map((owner) => owner?.ownerId));
  const draftedOwnerNames = uniqueNames(owners.map((owner) => owner?.ownerName));
  const filledTeams = filledOwnerIds.length;
  const openDraftSlots = Math.max(0, totalRosterSlots - filledTeams);
  const draftStatus = safeOwnerName(draftDetails?.status || drafts?.[0]?.status).toLowerCase();
  const draftType = inferDynastyDraftType(category, draftDetails);
  const draftRounds = Number(draftDetails?.settings?.rounds || draftDetails?.rounds || 0);
  const draftOrderType = safeOwnerName(
    draftDetails?.type || draftDetails?.metadata?.type || draftDetails?.settings?.type
  ).toLowerCase();
  const isPreDraft = draftStatus === "pre_draft";
  const isDrafting = draftStatus === "drafting" || draftStatus === "paused";
  const preDraftTeams = isPreDraft ? totalRosterSlots : 0;
  const draftingTeams = isDrafting ? totalRosterSlots : 0;
  const veteranDraftStatus = safeOwnerName(veteranDraftDetails?.status).toLowerCase();
  const rookieDraftStatus = safeOwnerName(rookieDraftDetails?.status || "pre_draft").toLowerCase();
  const veteranDraftedTeams = veteranDraftStatus === "complete" ? totalRosterSlots : 0;
  const rookieDraftedTeams = rookieDraftStatus === "complete" ? totalRosterSlots : 0;
  const ownerEntries = filledOwnerIds.map((ownerId) => ({
    ownerId,
    ownerName: userMap[ownerId] || ownerId,
    leagueName,
    stage: isPreDraft ? "pre_draft" : isDrafting ? "drafting" : "drafted",
    draftType,
  }));

  return {
    leagueId,
    leagueName,
    owners,
    weeklyRosters,
    summary: {
      leagueId,
      leagueName,
      division,
      valueFormat,
      totalRosterSlots,
      filledTeams,
      draftedTeams,
      openDraftSlots,
      preDraftTeams,
      draftingTeams,
      draftStatus,
      draftType,
      draftRounds,
      draftOrderType,
      dynastyVeteran:
        category === "dynasty" && veteranDraftDetails
          ? {
              exists: true,
              status: veteranDraftStatus || "pre_draft",
              totalTeams: totalRosterSlots,
              draftedTeams: veteranDraftedTeams,
              draftedOwnerNames: veteranDraftedTeams > 0 ? filledOwnerNames : [],
              draftedOwnerIds: veteranDraftedTeams > 0 ? filledOwnerIds : [],
              filledOwnerNames,
              filledOwnerIds,
            }
          : null,
      dynastyRookie:
        category === "dynasty"
          ? {
              exists: true,
              status: rookieDraftStatus || "pre_draft",
              totalTeams: totalRosterSlots,
              draftedTeams: rookieDraftedTeams,
              draftedOwnerNames: rookieDraftedTeams > 0 ? filledOwnerNames : [],
              draftedOwnerIds: rookieDraftedTeams > 0 ? filledOwnerIds : [],
              filledOwnerNames,
              filledOwnerIds,
            }
          : null,
      draftedOwnerNames,
      draftedOwnerIds,
      filledOwnerNames,
      filledOwnerIds,
      ownerEntries,
    },
  };
}




/** ============== Per-year chunk writer ============== */
function makeYearChunkWriter(year) {
  let idx = 1;
  let current = {};
  let size = 0;
  let currentRefs = [];
  const writtenParts = [];
  const leagueParts = {};

  function writePart() {
    const file = perYearPart(year, idx);
    writeJSONMin(file, current);
    const partName = path.basename(file);
    writtenParts.push(partName);
    currentRefs.forEach(({ category, leagueName }) => {
      leagueParts[category] = leagueParts[category] || {};
      leagueParts[category][leagueName] = partName;
    });
    idx++;
    current = {};
    size = 0;
    currentRefs = [];
  }

  function addPayload(obj, refs = []) {
    const bytes = sizeOf(obj);
    if (size > 0 && size + bytes > MAX_CHUNK_SIZE) writePart();
    current = mergeDeep(current, obj);
    size += bytes;
    currentRefs.push(...refs);
    if (size >= MAX_CHUNK_SIZE) writePart();
  }

  function finalize() {
    if (Object.keys(current).length) writePart();
    // The client polls this file's ETag to know when it should refetch the
    // leaderboard payload. Include a changing value even when part names stay
    // identical between builds.
    const manifest = {
      updatedAt: new Date().toISOString(),
      parts: writtenParts,
      leagueParts,
    };
    writeJSONMin(perYearManifest(year), manifest);
    return writtenParts;
  }

  return { addPayload, finalize };
}

/** ============== CLEANUP (selected years only) ============== */
function removeYearFiles(year) {
  if (!fs.existsSync(BACKUP_DIR)) return;
  fs.readdirSync(BACKUP_DIR).forEach(f => {
    if (f === `leaderboards_${year}.json`) fs.unlinkSync(path.join(BACKUP_DIR, f));
    if (f === `player_records_${year}.json`) fs.unlinkSync(path.join(BACKUP_DIR, f));
    if (f === `weekly_manifest_${year}.json`) fs.unlinkSync(path.join(BACKUP_DIR, f));
    if (new RegExp(`^weekly_rosters_${year}_part\\d+\\.json$`).test(f)) {
      fs.unlinkSync(path.join(BACKUP_DIR, f));
    }
  });
}

/** ============== MAIN ============== */
async function main() {
  let SELECTED_YEARS;
  let USE_CACHED_PLAYERS;
  let UPLOAD_TO_R2 = false;

  // ✅ CI mode: never prompt, always run current NFL season only
  if (IS_CI) {
    SELECTED_YEARS = [CURRENT_YEAR];
    USE_CACHED_PLAYERS =
      ENV_USE_CACHED_PLAYERS === undefined ? true : ENV_USE_CACHED_PLAYERS === "true";

    console.log(
      `🤖 CI mode: year=${CURRENT_YEAR}, useCachedPlayers=${USE_CACHED_PLAYERS}`
    );
  }
  // ✅ Optional env override (still works locally if you want it)
  else if (ENV_YEARS && ENV_YEARS.length) {
    SELECTED_YEARS = ENV_YEARS;

    USE_CACHED_PLAYERS =
      ENV_USE_CACHED_PLAYERS === undefined ? true : ENV_USE_CACHED_PLAYERS === "true";

    console.log(
      `⚙️  Env override: years=${SELECTED_YEARS.join(", ")}, useCachedPlayers=${USE_CACHED_PLAYERS}`
    );
  }
  // ✅ Local interactive mode
  else {
    const defaultYears = [
      String(getCurrentSeason()),
      String(getCurrentSeason() - 1),
      String(getCurrentSeason() - 2),
      String(getCurrentSeason() - 3),
    ];

    const availableYears = Object.keys(LEAGUE_MAP).map(String);
    const narrowed = defaultYears.filter((y) => availableYears.includes(y));
    const yearsForPrompt = narrowed.length ? narrowed : availableYears;

    const yearChoices = yearsForPrompt
      .slice()
      .sort((a, b) => Number(b) - Number(a))
      .map((y) => ({ title: y, value: y, selected: y === CURRENT_YEAR }));

    const ans = await prompts(
      [
        {
          type: "multiselect",
          name: "years",
          message: "Select year(s) to update",
          hint: "Space = toggle, Enter = confirm",
          choices: yearChoices,
          validate: (v) => (v.length ? true : "Pick at least one year"),
        },
        {
          type: "toggle",
          name: "useCachedPlayers",
          message: "Use cached Sleeper players if available?",
          initial: true,
          active: "Yes",
          inactive: "No",
        },
        {
          type: "toggle",
          name: "uploadToR2",
          message: "Upload generated leaderboard files to R2 when finished?",
          initial: false,
          active: "Yes",
          inactive: "No",
        },
      ],
      {
        onCancel: () => {
          console.log("Cancelled.");
          process.exit(0);
        },
      }
    );

    SELECTED_YEARS = Array.isArray(ans.years) && ans.years.length ? ans.years : yearsForPrompt;
    USE_CACHED_PLAYERS = ans.useCachedPlayers;

    UPLOAD_TO_R2 = !!ans.uploadToR2;
  }

  const playersDB = await getSleeperPlayers(USE_CACHED_PLAYERS);

  const totalLeagues = SELECTED_YEARS
    .flatMap((y) => Object.values(LEAGUE_MAP[y] || {}))
    .flatMap((obj) => Object.values(obj.divisions || {}).flat()).length;
  completed = 0;

  for (const year of SELECTED_YEARS) {
    console.log(`\n🧹 Clearing existing per-year files for ${year}…`);
    removeYearFiles(year);

    const weeklyData = {}; // { [category]: { [leagueName]: weeklyRosters } }
    const fullYear = {}; // { [category]: {...} }
    const yearSummaryAccumulator = {
      draftedTeams: 0,
      filledTeams: 0,
      preDraftTeams: 0,
      draftingTeams: 0,
      openDraftSlots: 0,
      totalRosterSlots: 0,
      totalLeagues: 0,
      draftedLeagues: 0,
      preDraftLeagues: 0,
      draftingLeagues: 0,
      activeDraftLeagues: 0,
      draftedOwnerNames: new Set(),
      filledOwnerNames: new Set(),
      activeModes: [],
      topOwnersByMode: {},
      modeCards: [],
    };

    const categories = LEAGUE_MAP[year] || {};
    for (const [category, details] of Object.entries(categories)) {
      const allResults = [];
      const weeklyCategoryData = {};
      const leagueNamesByDivision = {};
      const leagueIdsByName = {}; // leagueName -> leagueId (best-effort; assumes unique names per category)
      const leagueSummaries = [];

      for (const [division, leagues] of Object.entries(details.divisions)) {
        leagueNamesByDivision[division] = [];
        await Promise.all(
          leagues.map((leagueId) =>
            limit(async () => {
              const result = await processLeague(
                leagueId,
                division,
                playersDB,
                totalLeagues,
                category
              );
              leagueNamesByDivision[division].push(result.leagueName);
              leagueIdsByName[result.leagueName] = result.leagueId; // <-- add this
              allResults.push(...result.owners);
              weeklyCategoryData[result.leagueName] = result.weeklyRosters;
              if (result.summary) leagueSummaries.push(result.summary);
            })
          )
        );
      }

      // ✅ Stable ordering for league lists inside divisions.
      // (Big Game: D#L#, Mini: 101/201..., Redraft: #1/#2...)
      sortLeagueNamesInDivisions(leagueNamesByDivision);

      // ✅ Stable ordering for division lists.
      // Big Game divisions are labels ("The Boys", etc.) and should be ordered by their D#.
      // Mini Game divisions should be ordered by their numeric hundreds (100s, 200s, ...).
      const divisionsOriginal = Object.keys(details.divisions || {});
      let divisionsSorted = divisionsOriginal;
      if (category === "big_game" || category === "mini_game") {
        divisionsSorted = divisionsOriginal.slice().sort((a, b) => {
          const ka = divisionSortKey(a, leagueNamesByDivision[a]);
          const kb = divisionSortKey(b, leagueNamesByDivision[b]);
          if (ka.kind !== kb.kind) return ka.kind - kb.kind;
          if (ka.a !== kb.a) return ka.a - kb.a;
          return ka.t.localeCompare(kb.t);
        });
      }

      // Ensure JSON key order matches the divisions array (some UIs iterate keys).
      const leaguesByDivisionSorted = {};
      for (const div of divisionsSorted) {
        leaguesByDivisionSorted[div] = Array.isArray(leagueNamesByDivision[div])
          ? leagueNamesByDivision[div]
          : [];
      }

      // ✅ Explicit ordering metadata so downstream can sort without name parsing
      const divisionMeta = {};
      divisionsSorted.forEach((divName, i) => {
        divisionMeta[divName] = { order: i + 1 }; // 1-based feels nicer for humans
      });

      const leagueMeta = {};
      for (const divName of divisionsSorted) {
        const divOrder = divisionMeta[divName]?.order ?? 999;
        const leaguesInDiv = leaguesByDivisionSorted[divName] || [];
        leaguesInDiv.forEach((leagueName, j) => {
          leagueMeta[leagueName] = {
            leagueId: leagueIdsByName[leagueName] || null, // optional, but handy
            division: divName,
            divisionOrder: divOrder,
            leagueOrder: j + 1, // order within division
          };
        });
      }

      // ✅ Enrich owners so tables can sort instantly (no parsing)
      for (const o of allResults) {
        const dm = divisionMeta[o.division] || { order: 999 };
        const lm = leagueMeta[o.leagueName] || {
          divisionOrder: dm.order,
          leagueOrder: 999,
        };

        o.divisionOrder = dm.order;
        o.leagueOrder = lm.leagueOrder;

        // Single numeric key for stable sorting anywhere:
        // (divisionOrder 1..N) * 1000 + (leagueOrder 1..999)
        o.orderKey = (Number(lm.divisionOrder || dm.order || 999) * 1000) + Number(lm.leagueOrder || 999);
      }


      // ✅ Stable ordering for the owners list (prevents "random" ordering due to concurrency).
      const divisionIndex = new Map(divisionsSorted.map((d, i) => [d, i]));
      allResults.sort((a, b) => {
        const da = divisionIndex.has(a.division) ? divisionIndex.get(a.division) : 999;
        const db = divisionIndex.has(b.division) ? divisionIndex.get(b.division) : 999;
        if (da !== db) return da - db;

        const ka = leagueSortKey(a.leagueName);
        const kb = leagueSortKey(b.leagueName);
        if (ka.kind !== kb.kind) return ka.kind - kb.kind;
        if (ka.a !== kb.a) return ka.a - kb.a;
        if (ka.b !== kb.b) return ka.b - kb.b;
        if (ka.t !== kb.t) return ka.t.localeCompare(kb.t);

        const ta = Number(a.total || 0);
        const tb = Number(b.total || 0);
        if (ta !== tb) return tb - ta; // total desc

        return String(a.ownerName || "").localeCompare(String(b.ownerName || ""));
      });

      const weeks = [
        ...new Set(allResults.flatMap((o) => Object.keys(o.weekly))),
      ]
        .map(Number)
        .sort((a, b) => a - b);

      const catPayload = {
        name: details.name,
        weeks,
        owners: allResults,
        divisions: divisionsSorted,
        leaguesByDivision: leaguesByDivisionSorted,

        // ✅ New: explicit ordering + lookup metadata
        divisionMeta,
        leagueMeta,
      };

      const categorySummary = buildCategorySummary({
        category,
        details,
        owners: allResults,
        leagueSummaries,
      });
      catPayload.summary = categorySummary;


      if (String(year) === CURRENT_YEAR) {
        catPayload.updatedAt = new Date().toISOString();
      }

      fullYear[category] = catPayload;
      weeklyData[category] = weeklyCategoryData;

      yearSummaryAccumulator.draftedTeams += Number(categorySummary.draftedTeams || 0);
      yearSummaryAccumulator.filledTeams += Number(categorySummary.filledTeams || 0);
      yearSummaryAccumulator.preDraftTeams += Number(categorySummary.preDraftTeams || 0);
      yearSummaryAccumulator.draftingTeams += Number(categorySummary.draftingTeams || 0);
      yearSummaryAccumulator.openDraftSlots += Number(categorySummary.openDraftSlots || 0);
      yearSummaryAccumulator.totalRosterSlots += Number(categorySummary.totalRosterSlots || 0);
      yearSummaryAccumulator.totalLeagues += Number(categorySummary.totalLeagues || 0);
      yearSummaryAccumulator.draftedLeagues += Number(categorySummary.draftedLeagues || 0);
      yearSummaryAccumulator.preDraftLeagues += Number(categorySummary.preDraftLeagues || 0);
      yearSummaryAccumulator.draftingLeagues += Number(categorySummary.draftingLeagues || 0);
      yearSummaryAccumulator.activeDraftLeagues += Number(categorySummary.activeDraftLeagues || 0);

      leagueSummaries.forEach((league) => {
        uniqueNames(league?.draftedOwnerIds || league?.draftedOwnerNames).forEach((id) => yearSummaryAccumulator.draftedOwnerNames.add(id));
        uniqueNames(league?.filledOwnerIds || league?.filledOwnerNames).forEach((id) => yearSummaryAccumulator.filledOwnerNames.add(id));
      });

      yearSummaryAccumulator.activeModes.push(category);
      yearSummaryAccumulator.topOwnersByMode[category] = {
        key: category,
        name: categorySummary.name,
        rows: categorySummary.topOwners,
      };
      yearSummaryAccumulator.modeCards.push({
        key: category,
        name: categorySummary.name,
        draftedTeams: categorySummary.draftedTeams,
        draftedUniqueOwners: categorySummary.draftedUniqueOwners,
        uniqueOwnersOnceDrafted: categorySummary.uniqueOwnersOnceDrafted,
        preDraftTeams: categorySummary.preDraftTeams,
        draftingTeams: categorySummary.draftingTeams,
        totalLeagues: categorySummary.totalLeagues,
        draftedLeagues: categorySummary.draftedLeagues,
        draftingLeagues: categorySummary.draftingLeagues,
        activeDraftLeagues: categorySummary.activeDraftLeagues,
        draftTypeBreakdown: categorySummary.draftTypeBreakdown,
        totalRosterSlots: categorySummary.totalRosterSlots,
      });
    }

    fullYear.__summary = {
      draftedTeams: yearSummaryAccumulator.draftedTeams,
      draftedUniqueOwners: yearSummaryAccumulator.draftedOwnerNames.size,
      filledTeams: yearSummaryAccumulator.filledTeams,
      uniqueOwnersOnceDrafted: yearSummaryAccumulator.filledOwnerNames.size,
      preDraftTeams: yearSummaryAccumulator.preDraftTeams,
      draftingTeams: yearSummaryAccumulator.draftingTeams,
      openDraftSlots: yearSummaryAccumulator.openDraftSlots,
      totalRosterSlots: yearSummaryAccumulator.totalRosterSlots,
      totalLeagues: yearSummaryAccumulator.totalLeagues,
      draftedLeagues: yearSummaryAccumulator.draftedLeagues,
      preDraftLeagues: yearSummaryAccumulator.preDraftLeagues,
      draftingLeagues: yearSummaryAccumulator.draftingLeagues,
      activeDraftLeagues: yearSummaryAccumulator.activeDraftLeagues,
      activeModes: yearSummaryAccumulator.activeModes,
      topOwnersByMode: yearSummaryAccumulator.topOwnersByMode,
      modeCards: yearSummaryAccumulator.modeCards,
    };

    // Per-year leaderboards file: { "2025": { big_game: {...}, ... } }
    writeJSONMin(perYearLeaderboards(year), { [year]: fullYear });
    const recordsUpdatedAt = Object.values(fullYear)
      .map((mode) => mode?.updatedAt)
      .filter(Boolean)
      .sort((a, b) => Date.parse(b) - Date.parse(a))[0] || new Date().toISOString();
    writeJSONMin(perYearPlayerRecords(year), buildPlayerRecords({ year, yearBlock: fullYear, updatedAt: recordsUpdatedAt }));
    console.log(`Wrote player_records_${year}.json`);
    console.log(`💾 Wrote leaderboards_${year}.json`);

    // Chunk per-year weekly data into weekly_rosters_${year}_part*.json
    const chunker = makeYearChunkWriter(year);
    for (const [category, catData] of Object.entries(weeklyData)) {
      const catPayload = { [year]: { [category]: catData } };
      const catBytes = sizeOf(catPayload);

      if (catBytes <= MAX_CHUNK_SIZE) {
        chunker.addPayload(
          catPayload,
          Object.keys(catData).map((leagueName) => ({ category, leagueName }))
        );
      } else {
        let bucket = {};
        let bucketSize = 0;
        let bucketRefs = [];

        const flush = () => {
          if (!Object.keys(bucket).length) return;
          chunker.addPayload(bucket, bucketRefs);
          bucket = {};
          bucketSize = 0;
          bucketRefs = [];
        };

        for (const [leagueName, leagueObj] of Object.entries(catData)) {
          const leaguePayload = {
            [year]: { [category]: { [leagueName]: leagueObj } },
          };
          const lb = sizeOf(leaguePayload);

          if (lb > MAX_CHUNK_SIZE) {
            flush();
            chunker.addPayload(leaguePayload, [{ category, leagueName }]);
            continue;
          }
          if (bucketSize + lb > MAX_CHUNK_SIZE && bucketSize > 0) flush();
          bucket = mergeDeep(bucket, leaguePayload);
          bucketSize += lb;
          bucketRefs.push({ category, leagueName });
        }
        flush();
      }
    }

    const parts = chunker.finalize();
    console.log(
      `🧭 Wrote weekly_manifest_${year}.json with ${parts.length} part(s)`
    );
  }

  // Optional local upload step
  if (UPLOAD_TO_R2) {
    try {
      await uploadFilesToR2(SELECTED_YEARS);
    } catch (err) {
      console.error("\n❌ R2 upload failed:", err?.message || err);
      process.exit(1);
    }
  }



  console.log("\n✅ Done (per-year only). Upload the year files you rebuilt.");
}


main().catch(e => {
  console.error(e);
  process.exit(1);
});
