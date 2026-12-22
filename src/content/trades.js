/*
 * The built-in content pack: original Albanian texts, no AI key needed.
 *
 * Mini-syntax, expanded by src/text.js:
 *   {a|b|c}      one of the options
 *   {m2:40-110}  a random whole number, remembered under that name
 *   {m2}         the remembered number again
 *   {city}       "Prishtinë" (after "në")      {from}  "Prishtina" (after "nga")
 *
 * price: [low, high] in EUR for the whole job, or { per, rate: [low, high], min } for a price per unit.
 * days:  [low, high] working days.
 * category: slugs of the Kryje category, best match first.
 * Prices are Claude's estimates of labour in Kosovo and Albania, not measured market data. Check them in review.
 */
import { REPLIES } from './replies.js';

const r = (title, text, price, days) => ({ title, text, price, days });

export const TRADES = [
  {
    key: 'hidraulik', label: 'Hidraulik', category: ['pune-hidraulike'],
    skills: ['Ndërrim gypash', 'Montim sanitarësh', 'Zhbllokim kanalizimi', 'Montim bojleri', 'Gjetje e rrjedhjeve', 'Instalime të reja të ujit'],
    does: ['punë hidraulike, ndërrim të gypave dhe montim të sanitarëve', 'instalime të ujit dhe kanalizimit në banesa e shtëpi', 'riparim të rrjedhjeve, montim bojlerësh dhe pajisje banjoje'],
    requests: [
      r('{Kërkoj hidraulik për ndërrimin e gypave në banjo|Ndërrim gypash në banjo|Gypat e vjetër në banjo duhen ndërruar}',
        'Gypat në banjo janë të vjetër {dhe kanë filluar të rrjedhin|dhe presioni i ujit ka rënë shumë}. {Banesa është në katin e {k:2-8}-të|Banjoja është rreth {m2:4-8} metra katrorë}. Dua t\'i ndërrojmë krejt para se të vendosen pllakat e reja.', [180, 420], [2, 4]),
      r('{Pika uji nën lavaman|Rrjedh lavamani|Rrjedhje uji nën lavaman}',
        'Nën lavamanin e {kuzhinës|banjos} pikon uji {prej disa ditësh|prej një jave|qe dy ditë}. {E kam shtrënguar vetë, por s\'ka ndihmuar|Kam vënë një enë poshtë, por po përkeqësohet}. Besoj që duhet ndërruar sifoni ose gypi.', [20, 55], [1, 1]),
      r('{Montim bojleri|Duhet montuar një bojler i ri|Ndërrim i bojlerit në banjo}',
        'Kam blerë bojler {50|80|100} litra dhe më duhet dikush ta heqë të vjetrin e ta montojë të riun. {Lidhjet e ujit ekzistojnë|Muri është me tulla, pra mban mirë}.', [35, 80], [1, 1]),
      r('{Kanalizim i bllokuar|Zhbllokim kanalizimi në shtëpi|Uji s\'po largohet në banjo}',
        'Uji në {dush|banjo dhe kuzhinë|banjon e përdhesës} largohet shumë ngadalë {dhe vjen erë|dhe ndonjëherë kthehet mbrapsht}. {Kam provuar me mjete nga dyqani, pa sukses|Shtëpia është e vjetër, rreth {v:20-40} vjet}.', [30, 110], [1, 1]),
      r('{Montim i sanitarëve në banjo të re|Vendosja e dushit, lavamanit dhe WC-së|Kompletim i banjos me sanitarë}',
        'Banjoja është e përfunduar me pllaka. Kanë mbetur për t\'u montuar {dushi, lavamani dhe WC-ja|vaska, lavamani dhe bateritë|kabina e dushit dhe WC-ja e varur}. {Pajisjet i kam të blera|Pajisjet janë në banesë}.', [90, 220], [1, 2]),
      r('{Instalimi i ujit për shtëpi të re|Hidraulik për shtëpi në ndërtim|Instalim i ujit dhe kanalizimit nga fillimi}',
        'Shtëpia është {me dy kate|përdhese|me dy kate dhe bodrum}, rreth {m2:110-220} m². Duhet bërë gjithë instalimi i ujit dhe kanalizimit: {dy banjo dhe një kuzhinë|tri banjo, kuzhina dhe lavanderia}. {Projektin e kam|Muret janë të përfunduara}.', { per: 'm2', rate: [7, 12], min: 700 }, [6, 14]),
    ],
  },
  {
    key: 'elektricist', label: 'Elektricist', category: ['pune-elektrike'],
    skills: ['Instalime të reja', 'Tabela e siguresave', 'Ndriçim LED', 'Priza dhe çelësa', 'Gjetje defektesh', 'Linja për klimë dhe bojler'],
    does: ['instalime elektrike dhe mirëmbajtje të objekteve banesore', 'ndriçim, tabela siguresash dhe gjetje të defekteve', 'instalime të reja dhe ndërrim të atyre të vjetra në banesa'],
    requests: [
      r('{Më duhet një elektricist për ndriçimin|Vendosje dritash LED në banesë|Montim i ndriçimit në {sallon|dhomën e ditës}}',
        'Jam duke renovuar banesën dhe duhen vendosur {n:8-24} drita {LED në tavan të lëshuar|të vogla në tavan} {dhe disa çelësa të rinj|dhe një shirit LED}. Kabllot {janë të tërhequra|janë pjesërisht gati}.', { per: 'n', rate: [5, 9], min: 60 }, [1, 2]),
      r('{Bie siguresa vazhdimisht|Siguresa bie sa herë ndez {furrën|bojlerin}|Problem me siguresat në shtëpi}',
        'Prej {disa ditësh|javës së kaluar} bie siguresa {kur punojnë dy pajisje njëkohësisht|kur ndizet bojleri|pa ndonjë arsye të dukshme}. {Tabela është e vjetër|Shtëpia është e viteve \'90}. Duhet dikush ta gjejë defektin.', [25, 80], [1, 1]),
      r('{Instalim elektrik i plotë|Ndërrim i krejt instalimit elektrik|Instalim i ri elektrik për banesë} {m2:55-120} m²',
        'Banesa po renovohet nga fillimi dhe muret janë të hapura. Duhen kabllot, prizat, çelësat dhe tabela e re. {Afërsisht {p:25-55} pika|Dëshiroj linja të veçanta për kuzhinën dhe klimat}. {Materialin mund ta blejmë bashkë|Materialin e siguroj unë}.', { per: 'm2', rate: [9, 15], min: 550 }, [4, 9]),
      r('{Shtim i disa prizave|Më duhen edhe {n:3-9} priza|Vendosje prizash në dhomë pune}',
        'Në {dhomën e punës|kuzhinë|dhomën e fëmijëve} na mungojnë prizat. {Duam t\'i shtojmë pa e dëmtuar shumë murin|Muri është prej gipsi, besoj se është punë e lehtë}. {I kam edhe kabllot|Trego edhe sa kushton materiali}.', [40, 120], [1, 1]),
      r('{Linjë e re për klimë|Linjë elektrike për {klimë|sobë elektrike|pllakë me induksion}|Kabllo e veçantë për pajisje të fortë}',
        'Duhet një linjë e veçantë nga tabela deri te {dhoma e ditës|kuzhina}, rreth {n:6-18} metra. {Mund të kalojë me kanalizë|Do të dëshiroja të futet në mur}.', [45, 130], [1, 1]),
      r('{Ndriçim në oborr|Drita për oborrin dhe hyrjen|Ndriçim i jashtëm i shtëpisë}',
        'Dua {n:4-12} drita në oborr {përgjatë rrugicës|rreth shtëpisë} me sensor {lëvizjeje|drite}. {Gërmimin e bëj vetë|Duhet hapur edhe kanali për kabllo}.', [90, 280], [1, 3]),
    ],
  },
  {
    key: 'klima', label: 'Teknik i klimave', category: ['klima-ngrohje'],
    skills: ['Montim klimash', 'Servisim dhe pastrim', 'Mbushje me gaz', 'Zhvendosje e klimës'],
    does: ['montim, servisim dhe mbushje me gaz të klimave', 'klima shtëpiake dhe për lokale, nga montimi te mirëmbajtja'],
    requests: [
      r('{Montim klime|Montim i {n:2-3} klimave|Kërkoj teknik për montimin e klimës}',
        '{Klimat i kam të blera|Pajisjen e kam në banesë}, {12.000|18.000|9.000} BTU. {Njësia e jashtme shkon në ballkon|Njësia e jashtme duhet të vendoset në fasadë, kati {k:2-5}}. {Vrima në mur ekziston|Duhet hapur edhe vrima në mur}.', [60, 190], [1, 1]),
      r('{Klima s\'po ftoh|Klima fryn, por nuk ftoh|Mbushje e klimës me gaz}',
        'Klima punon, por ajri del i {vakët|ngrohtë}. {Është rreth {v:3-9} vjet e vjetër|Vitin e kaluar ka punuar mirë}. {Ndoshta i duhet gaz|S\'e di a është gazi apo diçka tjetër}.', [30, 90], [1, 1]),
      r('{Servisim i klimave para sezonit|Pastrim i {n:2-5} klimave|Pastrim dhe kontroll i klimave}',
        'Kam {n:2-5} klima {në shtëpi|në zyrë} që s\'janë pastruar prej {kohësh|dy vjetësh}. Dua pastrim të filtrave dhe të njësive të jashtme{, si dhe kontroll të gazit|}.', { per: 'n', rate: [18, 30], min: 35 }, [1, 1]),
      r('{Zhvendosje e klimës në dhomë tjetër|Heqje dhe rimontim i klimës|Po ndërroj banesë, duhet hequr klima}',
        'Duhet hequr klima nga {dhoma e gjumit|banesa e vjetër} dhe të montohet {në sallon|në banesën e re, {n:2-12} km larg}. {Gypat janë rreth 4 metra|S\'e di a mund të përdoren gypat e njëjtë}.', [70, 160], [1, 1]),
    ],
  },
  {
    key: 'ngrohje', label: 'Teknik i ngrohjes', category: ['klima-ngrohje'],
    skills: ['Ngrohje qendrore', 'Ngrohje dyshemeje', 'Montim radiatorësh', 'Kaldaja me pelet', 'Pompa termike'],
    does: ['ngrohje qendrore, radiatorë dhe kaldaja me pelet', 'ngrohje dyshemeje, pompa termike dhe servisim të kaldajave'],
    requests: [
      r('{Radiatorët s\'ngrohen mirë|Dy radiatorë mbeten të ftohtë|Problem me ngrohjen qendrore}',
        '{Radiatorët në katin e dytë|Dy radiatorë në fund të banesës} mbeten {të ftohtë|të vakët} edhe pse kaldaja punon. {I kam nxjerrë ajrin, por prapë njësoj|Ndoshta duhet larë sistemi}.', [30, 110], [1, 1]),
      r('{Ngrohje qendrore për shtëpi|Instalim i ngrohjes qendrore|Ngrohje me radiatorë për shtëpi} {m2:90-200} m²',
        'Shtëpia ka {n:7-14} radiatorë të planifikuar dhe dhomë për kaldajë. {Po mendoj për pelet|S\'kam vendosur ende: pelet apo pompë termike}. Dua ofertë për {punën|punën dhe materialin veç e veç}.', { per: 'm2', rate: [8, 14], min: 800 }, [5, 10]),
      r('{Ngrohje dyshemeje në përdhesë|Shtrim i ngrohjes së dyshemesë|Ngrohje nën dysheme}, {m2:45-120} m²',
        'Izolimi është {i vendosur|gati të vendoset} dhe pas gypave hidhet estrihu. {Kolektorin e kam blerë|Më duhet këshillë edhe për kolektorin}. {Objekti është i thatë dhe i mbyllur|Punët mund të nisin menjëherë}.', { per: 'm2', rate: [6, 10], min: 350 }, [2, 5]),
      r('{Servisim i kaldajës me pelet|Kaldaja me pelet fiket vetë|Pastrim dhe kontroll i kaldajës}',
        'Kaldaja {fiket pas disa minutash|jep gabim gjatë ndezjes|bën shumë tym}. {E kemi pastruar vetë, por s\'u rregullua|Ka tri vjet pa servis}. {Shtëpia po ftohet, prandaj sa më shpejt|S\'është shumë urgjente}.', [40, 120], [1, 1]),
    ],
  },
  {
    key: 'pllaka', label: 'Pllakashtrues', category: ['pllaka-qeramike'],
    skills: ['Pllaka në banjo', 'Dysheme qeramike', 'Hidroizolim', 'Fugim', 'Pllaka me format të madh', 'Shkallë'],
    does: ['shtrim të pllakave në banjo, kuzhina dhe tarraca', 'pllaka me format të madh, hidroizolim dhe fugim'],
    requests: [
      r('{Kërkoj mjeshtër për pllaka në kuzhinë|Vendosje pllakash në kuzhinë|Pllaka për dyshemenë e kuzhinës}',
        'Sipërfaqja është rreth {m2:10-26} metra katrorë. {Materialin e kam blerë, më duhet vetëm puna|Pllakat janë 60x60 dhe i kam në shtëpi}. {Dyshemeja është e rrafshët|Pllakat e vjetra duhen hequr}.', { per: 'm2', rate: [11, 17], min: 140 }, [2, 4]),
      r('{Pllaka për banjo të re|Shtrim i pllakave në banjo, mur dhe dysheme|Banjo komplet me pllaka}',
        'Banjoja ka {m2:18-34} m² gjithsej, mur dhe dysheme. {Hidroizolimi duhet bërë te dushi|Hidrauliku e ka kryer pjesën e vet}. {Pllakat 60x120|Pllakat 30x60}, {të blera|do t\'i blej këtë javë}.', { per: 'm2', rate: [13, 20], min: 260 }, [3, 7]),
      r('{Rregullim i pllakave në ballkon|Ballkoni lëshon ujë|Pllaka të reja në ballkon me hidroizolim}',
        'Pllakat e ballkonit janë {ngritur|çarë} dhe uji {kalon te fqinji poshtë|futet nën to}. Ballkoni është {m2:5-14} m². Duhen hequr të vjetrat, hidroizolimi dhe pllaka të reja për jashtë.', { per: 'm2', rate: [20, 32], min: 150 }, [2, 5]),
      r('{Rifugim i pllakave në banjo|Fugat janë nxirë, duhen ndërruar|Fuga të reja në dush}',
        'Fugat {te dushi|në krejt banjon} janë nxirë {dhe në disa vende kanë rënë|dhe s\'pastrohen më}. Pllakat janë në rregull, {s\'dua t\'i ndërroj|vetëm fugat}.', [45, 130], [1, 2]),
      r('{Pllaka për shkallë|Veshje e shkallëve me {pllaka|granit}|Shkallë të brendshme, {n:12-20} këmbë}',
        'Kam {n:12-20} këmbë shkallësh të brendshme për t\'u veshur. {Dua buzë kundër rrëshqitjes|Prerjet duhet të jenë të pastra, sepse duken}. {Shkalla është prej betoni|Materiali është gati}.', { per: 'n', rate: [9, 16], min: 130 }, [2, 5]),
    ],
  },
  {
    key: 'moler', label: 'Moler', category: ['moler'],
    skills: ['Lyerje brenda', 'Lyerje jashtë', 'Gletim', 'Heqje myku', 'Lyerje dekorative'],
    does: ['lyerje dhe gletim të banesave, zyrave e lokaleve', 'lyerje brenda dhe jashtë, riparim muresh dhe heqje myku'],
    requests: [
      r('{Lyerje e banesës|Lyerje banese {m2:50-110} m²|Kërkoj moler për banesë}',
        'Banesa ka {m2:50-110} m² {dhe është e zbrazët|dhe jetojmë brenda, pra dhomë pas dhome}. {Muret janë në gjendje të mirë, dy duar mjaftojnë|Ka disa vrima dhe plasaritje për t\'u mbushur}. {Ngjyra e bardhë kudo|Një mur në sallon me ngjyrë tjetër}.', { per: 'm2', rate: [3, 5.5], min: 160 }, [2, 5]),
      r('{Myk në dhomën e gjumit|Heqje myku dhe lyerje|Lagështi dhe myk në qoshe}',
        'Në {qoshen e dhomës së gjumit|murin nga veriu} del myk çdo dimër. {E kemi pastruar vetë disa herë, por kthehet|E kemi lyer dy herë pa sukses}. Dua trajtim të rregullt dhe pastaj lyerje.', [60, 190], [1, 3]),
      r('{Lyerje e një dhome|Lyerja e dhomës së fëmijëve|Një dhomë për lyerje para se të vijë bebja}',
        'Është një dhomë {n:10-18} m². {Dua ngjyrë të çelët, pa erë të fortë|Dy ngjyra: gjysma poshtë më e errët}. {Mobiljet i largoj vetë|Dhoma është e zbrazët}.', [55, 130], [1, 2]),
      r('{Lyerje e jashtme e shtëpisë|Shtëpia duhet lyer jashtë|Ngjyrosje e fasadës}',
        'Shtëpi {dykatëshe|përdhese}, rreth {m2:120-260} m² mur i jashtëm. {Fasada është e mirë, vetëm ngjyra është zbehur|Ka disa plasaritje të vogla}. {Skelën duhet ta sjellë mjeshtri|Skelën mund ta siguroj unë}.', { per: 'm2', rate: [3, 6], min: 400 }, [3, 7]),
      r('{Gletim dhe lyerje|Gletim i mureve dhe lyerje|Mure të reja për gletim}, {m2:80-190} m²',
        'Muret janë {të suvatuara dhe të thata|prej knaufi, me fuga të mbyllura}. Duhen {dy|dy ose tri} duar glet, zmerilim dhe lyerje. {Kërkoj mur të lëmuar, se kemi shumë dritë|S\'kam nxitim, por dua punë të pastër}.', { per: 'm2', rate: [4, 7], min: 350 }, [4, 9]),
    ],
  },
  {
    key: 'knauf', label: 'Mjeshtër për knauf', category: ['knauf-gips'],
    skills: ['Tavan i lëshuar', 'Mure ndarëse', 'Nisha për LED', 'Izolim akustik'],
    does: ['tavane të lëshuara, mure ndarëse dhe nisha prej gipsi', 'punë knaufi me izolim termik e akustik'],
    requests: [
      r('{Tavan i lëshuar me LED|Tavan prej knaufi në sallon|Knauf në tavan me ndriçim}',
        'Salloni është {m2:18-40} m². Dua tavan {të thjeshtë me drita LED|me nishë rreth e rrotull për shirit LED}. {Lartësia është 2.80 m|Elektricistin e kam}. {Kam disa foto si shembull|Pranoj edhe propozime}.', { per: 'm2', rate: [11, 19], min: 250 }, [2, 5]),
      r('{Mur ndarës prej gipsi|Ndarje e dhomës në dy pjesë|Mur knaufi me derë}',
        'Dua ta ndaj {dhomën e madhe|zyrën} me një mur {n:3-6} metra {dhe një derë|pa derë}. {Të ketë izolim zëri, sepse është dhomë gjumi|Brenda duhen lënë kabllo për dy priza}.', [140, 340], [1, 3]),
      r('{Vesh me knauf nënkulmin|Rregullim i papafingos me knauf|Nënkulm për dhomë banimi}',
        'Nënkulmi ka rreth {m2:40-90} m² dhe duam ta bëjmë të banueshëm. Duhen {leshi i gurit, folia dhe pllakat|izolimi dhe pllakat e gipsit}. {Kulmi është i ri|Dritaret e kulmit janë vendosur}.', { per: 'm2', rate: [12, 20], min: 550 }, [5, 10]),
      r('{Riparim i tavanit prej gipsi|Tavani është dëmtuar nga uji|Vrimë në tavan knaufi}',
        'Pas një rrjedhjeje {nga kati sipër|të gypit} tavani është {njollosur dhe fryrë|dëmtuar} në rreth {n:2-6} m². {Rrjedhja është rregulluar|Tani është i thatë}. Duhet prerë pjesa e keqe dhe mbyllur.', [50, 150], [1, 2]),
    ],
  },
  {
    key: 'druri', label: 'Zdrukthëtar', category: ['punime-druri'],
    skills: ['Kuzhina me porosi', 'Dollapë', 'Dyer druri', 'Restaurim', 'Pergola'],
    does: ['mobilje me porosi: kuzhina, dollapë dhe rafte', 'punime druri, dyer dhe restaurim të mobiljeve të vjetra'],
    requests: [
      r('{Dollap me porosi për dhomë gjumi|Dollap deri në tavan|Dollap me dyer rrëshqitëse}',
        'Muri ka {n:240-380} cm gjerësi dhe tavani 2.70 m. Dua dollap {me dyer rrëshqitëse|me tri dyer dhe sirtarë poshtë}, ngjyrë {e bardhë|lisi}. {Matjet duhen marrë në vend|Kam një skicë të thjeshtë}.', [380, 850], [7, 15]),
      r('{Kuzhinë me porosi|Kuzhinë e re në formë L|Kërkoj zdrukthëtar për kuzhinë}',
        'Kuzhina është rreth {n:3-6} metra gjatësi, {në formë L|e drejtë}. {Dyert MDF mat|Dua dyer të lehta për pastrim}. {Pajisjet janë inkaso dhe i kam blerë|Duhet vend për frigorifer dhe enëlarëse}. Çmim me montim, ju lutem.', { per: 'n', rate: [230, 380], min: 900 }, [12, 25]),
      r('{Riparim i derës prej druri|Dera e dhomës s\'mbyllet|Dyert e vjetra duan rregullim}',
        '{Dy dyer janë fryrë dhe fërkohen në dysheme|Dera e hyrjes është fryrë dhe s\'mbyllet mirë|Tri dyer të brendshme fërkohen në kasë}. {Druri është masiv, prandaj s\'dua ndërrim|Ndoshta mjafton zdrukthimi dhe mentesha të reja}.', [30, 90], [1, 1]),
      r('{Pergolë druri në oborr|Pergolë para shtëpisë|Strehë druri për tarracë}',
        'Dua një pergolë {n:3-5} x {g:3-4} metra {mbi tarracë|pranë murit të shtëpisë}. {Druri i trajtuar për jashtë|Me mbulesë polikarbonati}. {Baza prej betoni ekziston|Duhen edhe bazat}.', [450, 1100], [4, 9]),
      r('{Restaurim i një tavoline të vjetër|Tavolinë dhe karrige për restaurim|Rifreskim i mobiljeve të vjetra}',
        'Kam një tavolinë {të gjyshit|të vjetër prej arre} dhe {n:4-6} karrige. Duhen zmerilim, ngjitje të disa pjesëve dhe llak i ri. {Mund t\'i sjell te punëtoria|Do të doja t\'i merrni ju}.', [110, 280], [5, 12]),
    ],
  },
  {
    key: 'mobilje', label: 'Montues mobiliesh', category: ['montim-rregullim-mobiljesh'],
    skills: ['Montim kuzhine', 'Montim dollapësh', 'Mobilje nga interneti', 'Çmontim dhe rimontim'],
    does: ['montim kuzhinash, dollapësh dhe mobiljesh të porositura', 'montim, çmontim dhe rregullim mobiljesh në shtëpi e zyra'],
    requests: [
      r('{Më duhet një mjeshtër për montimin e kuzhinës|Montim kuzhine|Kuzhinë e re për montim}',
        'Kam porositur kuzhinë të re, rreth {n:3-6} metra. Duhet montimi i elementeve, {prerja e pllakës së punës|vendosja e lavamanit} dhe {lidhja e aspiratorit|vendosja e furrës}. {Elementet arrijnë këtë javë|Elementet janë në banesë}.', { per: 'n', rate: [35, 60], min: 130 }, [1, 2]),
      r('{Montim dollapi dhe krevati|Montim i mobiljeve të dhomës së gjumit|Dhomë gjumi për montim}',
        'Kanë ardhur {krevati, dy komodina dhe dollapi|dollapi me gjashtë dyer dhe krevati} në kuti. {Udhëzimet janë brenda|Kati i {k:2-7}-të, me ashensor}. Preferoj {pasdite|të shtunën}.', [45, 120], [1, 1]),
      r('{Montim i {n:4-15} tavolinave për zyrë|Mobilje zyre për montim|Tavolina dhe karrige zyre}',
        'Hapim zyrë të re dhe kemi {n:4-15} tavolina pune {me karrige|dhe disa rafte}. {Duhet të jenë gati para fundit të muajit|Mund të punohet edhe mbrëmjeve}.', { per: 'n', rate: [9, 16], min: 60 }, [1, 2]),
      r('{Çmontim dhe rimontim mobiljesh për shpërngulje|Shpërngulje: dollapë për çmontim|Çmontim dollapi dhe montim në banesën e re}',
        'Po shpërngulemi brenda qytetit. Duhen çmontuar {dy dollapë dhe një krevat|kuzhina dhe një dollap i madh} dhe montuar në banesën e re. {Transportin e kam|Tregoni nëse ofroni edhe transport}.', [70, 190], [1, 2]),
    ],
  },
  {
    key: 'fasade', label: 'Punëtor i fasadave', category: ['fasada'],
    skills: ['Termoizolim', 'Stiropor dhe lesh guri', 'Suva dekorative', 'Skelë', 'Riparim fasade'],
    does: ['fasada me termoizolim dhe suva dekorative', 'izolim të jashtëm të shtëpive dhe riparim fasadash'],
    requests: [
      r('{Fasadë me stiropor|Termoizolim i shtëpisë|Fasadë e re për shtëpi} {m2:140-320} m²',
        'Shtëpi {dykatëshe|trikatëshe}, rreth {m2:140-320} m² fasadë. Dua stiropor {8|10|12} cm, rrjetë dhe suva dekorative. {Tregoni çmimin me skelë|Dritaret janë të ndërruara}. {Dëshiroj të kryhet para se të ftohet moti|Afati mund të diskutohet}.', { per: 'm2', rate: [9, 15], min: 1300 }, [8, 18]),
      r('{Riparim i fasadës|Fasada ka plasaritje|Pjesë e fasadës ka rënë}',
        '{Pas dimrit|Pas shirave} ka {rënë suvaja|dalë plasaritje} në {murin nga veriu|qoshen e shtëpisë}, rreth {m2:6-25} m². {Dua të rregullohet dhe të barazohet ngjyra|Të kontrollohet edhe pjesa tjetër}.', [120, 420], [1, 4]),
      r('{Izolim i murit nga veriu|Izolim vetëm i një muri|Dhoma ftohet nga muri i jashtëm}',
        'Njëri mur, rreth {m2:30-60} m², është i ftohtë dhe brenda del lagështi. {Kati i parë dhe i dytë|Është kati i {k:2-4}-të, duhet skelë}. A ia vlen ta izolojmë vetëm atë?', { per: 'm2', rate: [11, 18], min: 380 }, [2, 5]),
      r('{Fasadë druri dhe guri dekorativ|Gur dekorativ te hyrja|Veshje me gur te hyrja e shtëpisë}',
        'Te hyrja dua të vesh rreth {m2:8-25} m² me gur dekorativ. {Gurin e kam zgjedhur|Gurin mund ta propozoni ju}. {Muri është me suva|Muri është me stiropor, s\'e di a mban}.', { per: 'm2', rate: [16, 28], min: 200 }, [2, 5]),
    ],
  },
  {
    key: 'parket', label: 'Shtrues laminati dhe parketi', category: ['laminat-parket'],
    skills: ['Shtrim laminati', 'Parket druri', 'Zmerilim dhe llakim', 'Sokle'],
    does: ['shtrim laminati dhe parketi, me sokle dhe profile', 'parket druri, zmerilim dhe llakim'],
    requests: [
      r('{Shtrim laminati|Laminat për {n:2-4} dhoma|Kërkoj mjeshtër për laminat}, {m2:30-95} m²',
        'Laminati {është i blerë, 8 mm|do të blihet këtë javë}. Sipërfaqja {m2:30-95} m². {Dyshemeja është prej betoni, e rrafshët|Poshtë ka pllaka, dua ta shtroj mbi to}. Duhen edhe soklet {dhe kalimet te dyert|}.', { per: 'm2', rate: [3, 5.5], min: 110 }, [1, 3]),
      r('{Zmerilim dhe llakim i parketit|Parketi i vjetër duhet rifreskuar|Llakim parketi} {m2:25-70} m²',
        'Parketi është {prej lisi, rreth {v:15-35} vjet i vjetër|i gërvishtur në sallon}. Dua zmerilim dhe {tri|dy} duar llak {mat|gjysmë mat}. {Mobiljet largohen para punës|Banesa do të jetë e zbrazët}.', { per: 'm2', rate: [7, 12], min: 220 }, [2, 5]),
      r('{Laminati është fryrë|Riparim laminati pas ujit|Disa dërrasa laminati për ndërrim}',
        'Na ka rrjedhur {lavatriçja|radiatori} dhe laminati është fryrë në {n:2-6} m². {Kam disa pako rezervë|S\'kam laminat të njëjtë, duhet gjetur i ngjashëm}.', [45, 130], [1, 1]),
      r('{Vendosje sokle|Sokle për gjithë banesën|Ndërrim i sokleve}, {n:40-90} metra',
        'Dyshemeja është e shtruar, mungojnë vetëm soklet, rreth {n:40-90} metra. {Soklet janë MDF të bardha|Soklet i kam}. {Muret s\'janë krejt drejt|Qoshet të priten me kënd}.', { per: 'n', rate: [1.4, 2.4], min: 70 }, [1, 1]),
    ],
  },
  {
    key: 'pastrim', label: 'Pastrues profesional', category: ['pastrim-dhe-mirembajtje'], mixed: true,
    skills: ['Pastrim i thellë', 'Pastrim pas renovimit', 'Larje tepihësh dhe kolltuqesh', 'Pastrim xhamash', 'Mirëmbajtje hyrjesh'],
    does: ['pastrim të banesave, zyrave dhe objekteve pas renovimit', 'pastrim të thellë, xhama dhe larje kolltuqesh'],
    requests: [
      r('{Pastrim pas renovimit|Pastrim i banesës pas mjeshtërve|Pastrim i thellë pas punimeve}',
        'Renovimi përfundoi dhe ka pluhur kudo. Banesa {m2:55-130} m², {me {n:4-9} dritare|me dy banjo}. {Duhen hequr edhe njollat e ngjyrës|Edhe brenda dollapëve}. {Mjetet i sjellni ju|Kam ujë dhe rrymë}.', { per: 'm2', rate: [1, 1.8], min: 60 }, [1, 2]),
      r('{Pastrim javor i banesës|Kërkoj dikë për pastrim një herë në javë|Pastrim i rregullt i shtëpisë}',
        'Na duhet ndihmë {një herë në javë|çdo dy javë} për banesë {m2:60-120} m². {Preferohet e premtja|Dita s\'ka rëndësi}. {Jemi familje me dy fëmijë|Kemi një mace}. Shkruani çmimin për një ardhje.', [18, 40], [1, 1]),
      r('{Larje kolltuqesh|Larje e garniturës dhe tepihut|Pastrim kimik i kolltuqeve}',
        'Garnitura është {këndore|me tre pjesë}, me ngjyrë të çelët dhe {disa njolla kafeje|pak erë nga lagështia}. {Edhe një tepih 2x3 m|Vetëm garnitura}. {Tregoni sa zgjat tharja|Duhet të përfundojë para fundjavës}.', [30, 75], [1, 1]),
      r('{Pastrim i dritareve|Larje xhamash në katin e {k:2-6}-të|Xhamat e lokalit për pastrim}',
        'Janë {n:6-20} dritare, {disa të larta|me grila}. {Nga jashtë s\'i arrijmë dot|Edhe kornizat}. {Një herë tani, pastaj ndoshta çdo muaj|Vetëm njëherë}.', { per: 'n', rate: [3, 5], min: 30 }, [1, 1]),
      r('{Pastrim i zyrës|Mirëmbajtje e zyrës dy herë në javë|Pastrim zyre pas orarit}',
        'Zyra ka {m2:70-200} m² dhe një kuzhinë të vogël. {Dy herë në javë pas orës 17:00|Çdo mbrëmje, nga e hëna në të premte}. {Na duhet faturë|Bashkëpunim afatgjatë}. Shkruani çmimin mujor.', [110, 320], [1, 2]),
    ],
  },
  {
    key: 'kopsht', label: 'Kopshtar', category: ['pune-ne-oborr-dhe-kopsht'],
    skills: ['Kositje', 'Krasitje pemësh', 'Mbjellje bari', 'Ujitje automatike', 'Shtrim bekatoni'],
    does: ['rregullim të oborreve, mbjellje bari dhe krasitje', 'kopshte, ujitje automatike dhe mirëmbajtje sezonale'],
    requests: [
      r('{Rregullim i oborrit|Oborr i ri me bar|Mbjellje bari në oborr}, {m2:80-350} m²',
        'Oborri ka mbetur me dhé pas ndërtimit. Dua nivelim dhe {bar të mbjellë|bar rulon}. {Një rrugicë deri te porta|Disa bimë përgjatë gardhit}. {Dheu i mirë duhet sjellë|Dheu është aty}.', { per: 'm2', rate: [2, 4.5], min: 250 }, [2, 6]),
      r('{Krasitje pemësh|Krasitje e {n:5-20} pemëve frutore|Pemët në oborr duan krasitje}',
        'Janë {n:5-20} pemë, kryesisht {mollë dhe kumbulla|qershi e dardha|ullinj}. {S\'janë krasitur prej tre vjetësh|Degët kanë arritur te kulmi}. {Degët t\'i largoni ju|Degët i djeg vetë}.', { per: 'n', rate: [6, 12], min: 50 }, [1, 2]),
      r('{Kositje bari|Kositje e oborrit çdo dy javë|Bar i lartë për kositje}',
        'Oborri {m2:150-600} m², {bari është rritur shumë|i rrafshët}. {Tani një herë, pastaj çdo dy javë gjatë verës|Vetëm njëherë}. {Edhe skajet pranë gardhit|Barin e kositur e lini në qoshe}.', [25, 80], [1, 1]),
      r('{Ujitje automatike për kopsht|Sistem ujitjeje me pika|Instalim i ujitjes në oborr}',
        'Dua ujitje automatike për {m2:100-300} m² {bar|bar dhe perime}. {Uji merret nga pusi|Kemi ujë nga rrjeti me presion të mirë}. {Me orar të programueshëm|Kontroll nga telefoni, nëse s\'kushton shumë}.', [260, 680], [2, 4]),
      r('{Bekaton në oborr|Shtrim bekatoni|Bekaton për parkim} {m2:40-150} m²',
        'Sipërfaqja {m2:40-150} m², për {parkim të dy veturave|rrugicë dhe tarracë}. {Baza me zhavorr është gati|Duhet edhe përgatitja e bazës}. {Kemi vendosur për gurin e hirtë 6 cm|Modelin e zgjedhim bashkë}.', { per: 'm2', rate: [6, 11], min: 320 }, [3, 7]),
    ],
  },
  {
    key: 'suvatim', label: 'Murator dhe suvatues', category: ['suvatim'],
    skills: ['Suvatim makinerik', 'Suvatim me dorë', 'Muratim me blloqe', 'Estrih', 'Mure rrethuese'],
    does: ['muratim dhe suvatim, brenda e jashtë', 'suvatim makinerik, estrih dhe punë të vogla muratimi'],
    requests: [
      r('{Suvatim i brendshëm|Suvatim i shtëpisë së re|Suvatim makinerik} {m2:180-480} m²',
        'Shtëpi e re, muret me {blloqe|tulla}, rreth {m2:180-480} m² për suvatim. {Instalimet e rrymës dhe ujit janë kryer|Instalimet kryhen brenda javës}. {Dua suvatim makinerik|Pranoj edhe me dorë, nëse del drejt}.', { per: 'm2', rate: [3.5, 6], min: 750 }, [4, 10]),
      r('{Mur rrethues prej blloqesh|Muratim i murit të oborrit|Mur rreth oborrit, {n:15-50} metra}',
        'Dua mur {n:15-50} metra gjatësi dhe rreth {1.2|1.5|1.8} m lartësi. {Themeli është i hapur|Duhet edhe themeli}. {Materialin e siguroj unë|Tregoni sasinë e materialit}.', { per: 'n', rate: [16, 30], min: 380 }, [3, 8]),
      r('{Estrih për përdhesë|Estrih {m2:60-160} m²|Hedhje estrihu}',
        'Sipërfaqja {m2:60-160} m², trashësia {5|6|7} cm. {Mbi ngrohje dyshemeje|Izolimi është i shtruar}. {Duhet të jetë në nivel për laminat|Me pompë, sepse është kati i dytë}.', { per: 'm2', rate: [4, 7], min: 320 }, [1, 3]),
      r('{Mbyllje e një dere me tulla|Hapje dere në mur|Rregullim muri: hapje për derë}',
        'Dua ta {mbyll derën e vjetër dhe ta suvatoj|hap një derë 90 cm në mur jombajtës}. {Muri është 12 cm|Pas punës duhet suvatuar buza}. {Punë e vogël, por e pastër|Banesa është e banuar}.', [80, 220], [1, 2]),
    ],
  },
  {
    key: 'renovim', label: 'Specialist për renovime', category: ['rregullime-te-brendshme-mure-dysheme'],
    skills: ['Renovim banjoje', 'Renovim banese', 'Koordinim i mjeshtërve', 'Demolim', 'Nivelim dyshemesh'],
    does: ['renovim të banesave dhe banjove, nga prishja te dorëzimi', 'renovime të plota dhe koordinim të punëve me mjeshtër të tjerë'],
    requests: [
      r('{Renovim i banjos|Renovim i plotë i banjos|Banjo e vjetër për renovim}',
        'Banjoja {m2:4-8} m² është e vjetër dhe dua ta ndërroj krejt: {pllakat, gypat dhe sanitarët|gjithçka nga fillimi}. {Vaska hiqet, vjen dush|Dua edhe WC të varur}. {Sanitarët i blej unë|Kërkoj një ekip që i kryen të gjitha}.', [900, 1900], [7, 14]),
      r('{Renovim i banesës|Renovim banese {m2:50-100} m²|Kërkoj ekip për renovim banese}',
        'Banesa {m2:50-100} m² ka nevojë për {dysheme, lyerje, dyer dhe banjo|punë të plota: instalime, mure, dysheme}. {Është e zbrazët, mund të nisni menjëherë|Dua të hyjmë brenda dy muajve}. Lutem ofertë {të ndarë sipas punëve|me afat}.', { per: 'm2', rate: [55, 105], min: 3500 }, [25, 55]),
      r('{Hapja e kuzhinës me sallonin|Heqje e murit mes kuzhinës dhe sallonit|Kuzhinë e hapur, heqje muri}',
        'Muri mes kuzhinës dhe sallonit {s\'është mbajtës, sipas projektit|duhet kontrolluar nëse mban}. Dua ta heqim, të rregullohen {dyshemeja dhe tavani|muret anësore}. {Mbeturinat të largohen|Kati i {k:2-6}-të, me ashensor}.', [320, 850], [3, 6]),
      r('{Nivelim i dyshemesë|Dysheme jo e rrafshët, duhet nivelim|Përgatitje dyshemeje për laminat}',
        'Dyshemeja ka deri në {n:2-4} cm dallim nga njëra anë në tjetrën. Sipërfaqja {m2:25-80} m². {Pas kësaj vjen laminati|Pastaj shtrohen pllakat}. {Pllakat e vjetra hiqen|Beton i zhveshur}.', { per: 'm2', rate: [5, 9], min: 170 }, [1, 3]),
      r('{Rregullim i bodrumit|Bodrum me lagështi|Bodrum për dhomë loje}',
        'Bodrumi {m2:30-80} m² ka {pak lagështi në një mur|mure të papunuara}. Dua ta bëjmë {dhomë për fëmijët|depo të pastër}. {Fillimisht duhet zgjidhur lagështia|Dritare ka, ajrosja është e mirë}.', [650, 2100], [6, 15]),
    ],
  },
  {
    key: 'dyer', label: 'Montues dyersh dhe dritaresh', category: ['dyer-dritare'],
    skills: ['Dritare PVC', 'Dyer të brendshme', 'Rregullim mekanizmash', 'Rrjeta kundër mushkonjave', 'Grila'],
    does: ['montim dhe rregullim të dyerve e dritareve PVC', 'dritare, dyer të brendshme, grila dhe rrjeta'],
    requests: [
      r('{Montim i dyerve të brendshme|{n:3-7} dyer të brendshme për montim|Kërkoj mjeshtër për dyer}',
        'Kam {n:3-7} dyer të reja me kasa. {Vrimat janë gati|Dyert e vjetra duhen hequr}. {Dyshemeja është e përfunduar|Laminati shtrohet para kësaj}. Dua montim me shkumë dhe {kapakë anësorë|rregullim të dorezave}.', { per: 'n', rate: [28, 48], min: 90 }, [1, 2]),
      r('{Dritarja s\'mbyllet mirë|Rregullim i dritareve PVC|Hyn ajër nga dritaret}',
        '{Dy|Tri|Katër} dritare {s\'mbyllen deri në fund|lëshojnë ajër në dimër}. {Janë PVC, rreth {v:8-18} vjet|Doreza rrotullohet kot}. {Ndoshta duhen vetëm goma dhe rregullim|Dua t\'i rregulloj, jo t\'i ndërroj}.', [30, 95], [1, 1]),
      r('{Ndërrim i dritareve|Dritare të reja PVC|Ofertë për {n:4-10} dritare}',
        'Dua t\'i ndërroj {n:4-10} dritare me PVC {me xham dyfish|me xham trefish}. {Dimensionet duhen marrë në vend|Kam dimensionet}. {Të vjetrat t\'i largoni ju|Edhe pragjet e brendshme}. Çmim me montim.', { per: 'n', rate: [130, 220], min: 600 }, [2, 4]),
      r('{Rrjeta kundër mushkonjave|Rrjeta për {n:4-9} dritare|Rrjetë për derën e ballkonit}',
        'Na duhen rrjeta për {n:4-9} dritare {dhe derën e ballkonit|}. {Me kornizë alumini|Të mund të hiqen në dimër}. {Ngjyrë e bardhë|Ngjyrë antracit}.', { per: 'n', rate: [16, 28], min: 70 }, [1, 2]),
    ],
  },
];

for (const t of TRADES) t.requests.forEach((q, i) => (q.replies = REPLIES[t.key][i]));

export const tradeByKey = new Map(TRADES.map((t) => [t.key, t]));

export const OPENINGS = ['Përshëndetje, ', 'Tungjatjeta. ', 'Përshëndetje! ', 'Mirëdita, ', 'Të nderuar mjeshtër, ', 'Mirëdita. '];
export const PLACE = [
  'Puna është në {city}.', 'Jemi në {city}.', 'Lokacioni: {city}.', 'Objekti gjendet në {city}{, afër qendrës|, pak jashtë qendrës|}.', 'Jam nga {from}.',
];
export const CLOSINGS = [
  'Nëse keni përvojë me këtë, dërgoni ofertën.', 'Ju lutem shkruani çmimin dhe kur mund të filloni.', 'Mund të vini ta shihni {pasdite|pas orës 17:00|fundjavës}.',
  'S\'kam shumë nxitim, më e rëndësishme është puna e mirë.', 'Do të doja të kryhet {brenda javës|këtë muaj|sa më shpejt}.', 'Faleminderit paraprakisht.',
  'Preferoj dikë që ka bërë punë të ngjashme.', 'Fotot tregojnë gjendjen e tanishme.', 'Tregoni nëse materiali është i përfshirë.', 'Mirëpres edhe këshilla.',
  'Çmimin e diskutojmë pasi ta shihni.', 'Kërkoj punë të pastër dhe afat të respektuar.',
];

export const CLIENT_BIOS = [
  'Jam nga {from} dhe herë pas here kam nevojë për shërbime në shtëpi.', 'Po kërkoj profesionistë për mirëmbajtjen dhe renovimin e banesës.',
  'Jetoj në {city} me familjen. {Po e rregullojmë shtëpinë pak nga pak|Shtëpia gjithmonë ka diçka për të rregulluar}.', 'Kam blerë banesë në {city} dhe po e bëj gati për të hyrë.',
  'Merrem me një lokal të vogël në {city}.', '{Vlerësoj komunikimin e qartë dhe punën në kohë|Për mua ka rëndësi puna e pastër dhe afati}.', 'Po ndërtoj shtëpi në {city}, prandaj më duhen mjeshtër të ndryshëm.',
  'Mirëmbaj disa banesa me qira në {city}.', 'Punoj gjithë ditën, ndaj preferoj takime pasdite.', 'Kujdesem edhe për shtëpinë e prindërve në {city}.',
];

export const MASTER_BIOS = [
  'Kam {y} vite përvojë në këtë zanat. Merrem me {does}. {Punoj në {city} dhe përreth|Mbuloj {city} dhe vendet afër}.',
  'Merrem me {does}. {Mundohem t\'i përfundoj punët brenda afatit të dakorduar|Çmimin e them para se të filloj}.',
  'Prej {y} vitesh punoj me {does}. {Ekipi ynë është i vogël, por i organizuar|Punoj vetë dhe përgjigjem për çdo detaj}.',
  '{Zanatin e kam mësuar nga babai|Kam nisur si ndihmës dhe sot punoj vetë}. Pas {y} vitesh përvojë, merrem me {does}.',
  'Ofroj {does} në {city}. {Vij e shoh punën para ofertës|Pranoj edhe punë të vogla}. Kam {y} vite përvojë.',
  'Përvojë: {y} vite. Shërbime: {does}. {Punoj edhe të shtunave|I përgjigjem mesazheve brenda ditës}.',
];

export const GENERIC_OFFERS = [
  'Mund ta kryej {këtë javë|brenda pak ditësh|nga e hëna}.', 'Mund të vij ta shoh punën dhe pastaj ta konfirmoj çmimin përfundimtar.', 'Mund të vij në {city} {këtë javë|nesër pasdite|në fundjavë}.',
  'Punoj shpesh në {city}, prandaj vij lehtë.', 'Çmimi është i përafërt, sipas përshkrimit.', 'Nëse s\'ka surpriza, çmimi s\'ndryshon.', 'Mund të nis menjëherë.', 'Kam kohë nga java e ardhshme.',
  'Nëse keni pyetje, më shkruani.', 'Kam bërë punë të ngjashme edhe më parë.', 'Për orarin merremi vesh lehtë.', 'Një foto e gjendjes së tanishme do të ndihmonte.',
];
