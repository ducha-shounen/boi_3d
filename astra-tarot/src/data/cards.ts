// Dữ liệu bộ bài ASTRA — 78 lá (22 Ẩn Chính + 56 Ẩn Phụ).
// `id` dùng làm tên file ảnh AI trong public/cards/<id>.webp.
// `motif` là hoạ tiết thiên thể procedural dùng khi lá chưa có ảnh.
//
// ⚠️ ĐÂY LÀ NGUỒN SỰ THẬT DUY NHẤT của bộ bài. Sửa file này xong PHẢI chạy
//    `npm run export-deck` để backend cập nhật theo (BE/app/data/deck.json).
//    Lệch phiên bản sẽ bị bắt qua `deck_hash` ở GET /api/health.

export type Suit = 'wands' | 'cups' | 'swords' | 'pentacles'

export type PlaceholderMotif =
  | 'moon'
  | 'sun'
  | 'star'
  | 'planet'
  | 'ringed'
  | 'comet'
  | 'galaxy'
  | 'nebula'
  | 'eclipse'
  | 'blackhole'
  | 'constellation'

export type Card = {
  id: string
  name: string
  arcana: 'major' | 'minor'
  suit?: Suit
  number: number // Ẩn Chính: 0..21; Ẩn Phụ: 1..14 (11=J,12=Kn,13=Q,14=K)
  numeral: string // chữ hiển thị: 'XVIII', 'ACE', 'QUEEN'...
  motif: PlaceholderMotif
  subtitle: string
  upright: string
  reversed: string
  keywords: string[]
  aiSubject: string
}

const ROMAN = [
  '0',
  'I',
  'II',
  'III',
  'IV',
  'V',
  'VI',
  'VII',
  'VIII',
  'IX',
  'X',
  'XI',
  'XII',
  'XIII',
  'XIV',
  'XV',
  'XVI',
  'XVII',
  'XVIII',
  'XIX',
  'XX',
  'XXI',
]

type MajorSpec = [
  name: string,
  motif: PlaceholderMotif,
  subtitle: string,
  upright: string,
  reversed: string,
  keywords: string[],
  aiSubject: string,
]

// 22 Ẩn Chính (theo số 0..21)
const MAJORS: MajorSpec[] = [
  [
    'The Fool',
    'comet',
    'THE LEAP INTO THE UNKNOWN',
    'Khởi đầu, tự do, ngây thơ, dấn thân',
    'Liều lĩnh, bốc đồng, thiếu chuẩn bị',
    ['khởi đầu', 'tự do', 'phiêu lưu'],
    'a youthful traveler stepping off a cliff of stars into a glowing cosmic void',
  ],
  [
    'The Magician',
    'star',
    'THE POWER OF WILL',
    'Sáng tạo, ý chí, hiện thực hoá, khéo léo',
    'Thao túng, ảo tưởng, tài năng bị lãng phí',
    ['sáng tạo', 'ý chí', 'quyền năng'],
    'a magician with one hand to the sky one to earth, channeling starlight through cosmic tools',
  ],
  [
    'The High Priestess',
    'moon',
    'THE MYSTERY OF INTUITION',
    'Trực giác, bí ẩn, tiềm thức, tĩnh lặng',
    'Bí mật che giấu, mất kết nối trực giác',
    ['trực giác', 'bí ẩn', 'tiềm thức'],
    'a veiled priestess seated between two pillars beneath a great crescent moon and starfield',
  ],
  [
    'The Empress',
    'nebula',
    'THE BLOOM OF CREATION',
    'Phồn thịnh, nuôi dưỡng, sáng tạo, tự nhiên',
    'Ỷ lại, bế tắc sáng tạo, bỏ bê bản thân',
    ['phồn thịnh', 'nuôi dưỡng', 'sung túc'],
    'a serene celestial mother crowned with stars amid a blooming rose nebula',
  ],
  [
    'The Emperor',
    'planet',
    'THE ORDER OF POWER',
    'Quyền lực, cấu trúc, ổn định, dẫn dắt',
    'Độc đoán, cứng nhắc, kiểm soát thái quá',
    ['quyền lực', 'trật tự', 'kỷ luật'],
    'a stern cosmic ruler on a throne of ringed planets and geometric order',
  ],
  [
    'The Hierophant',
    'sun',
    'THE KEEPER OF TRADITION',
    'Truyền thống, tri thức, dẫn đạo tinh thần',
    'Giáo điều, nổi loạn, phá vỡ khuôn mẫu',
    ['truyền thống', 'tín ngưỡng', 'chỉ dẫn'],
    'a radiant sage bestowing sacred knowledge, keys and a sunburst halo above two seekers',
  ],
  [
    'The Lovers',
    'star',
    'THE UNION OF HEARTS',
    'Tình yêu, kết đôi, lựa chọn, hoà hợp',
    'Bất hoà, chia rẽ, lựa chọn sai',
    ['tình yêu', 'gắn kết', 'lựa chọn'],
    'two figures joined beneath a guardian angel formed of twin stars and intertwined light',
  ],
  [
    'The Chariot',
    'comet',
    'THE DRIVE TO TRIUMPH',
    'Quyết tâm, chiến thắng, kiểm soát, tiến lên',
    'Mất phương hướng, thiếu tự chủ, bế tắc',
    ['quyết tâm', 'chiến thắng', 'ý chí'],
    'a warrior riding a chariot pulled by two comet-steeds across a star ocean',
  ],
  [
    'Strength',
    'sun',
    'THE GENTLE FORCE',
    'Dũng khí, kiên nhẫn, nội lực, từ ái',
    'Nghi ngờ bản thân, yếu đuối, nóng giận',
    ['dũng khí', 'nội lực', 'kiên nhẫn'],
    'a calm figure gently closing the jaws of a cosmic lion, an infinity of stars overhead',
  ],
  [
    'The Hermit',
    'moon',
    'THE INNER LANTERN',
    'Nội quan, khôn ngoan, tìm kiếm, cô tịch',
    'Cô lập, lạc lối, khép kín quá mức',
    ['nội quan', 'khôn ngoan', 'tĩnh lặng'],
    'a hooded hermit on a dark peak holding a lantern that contains a single bright star',
  ],
  [
    'Wheel of Fortune',
    'galaxy',
    'THE TURNING OF FATE',
    'Vận may, chu kỳ, bước ngoặt, số phận',
    'Xui rủi, kháng cự thay đổi, mất kiểm soát',
    ['vận mệnh', 'chu kỳ', 'bước ngoặt'],
    'a great spiral galaxy as a wheel of fortune ringed with zodiac glyphs',
  ],
  [
    'Justice',
    'constellation',
    'THE BALANCE OF TRUTH',
    'Công bằng, sự thật, nhân quả, minh bạch',
    'Bất công, thiên lệch, trốn tránh trách nhiệm',
    ['công bằng', 'sự thật', 'cân bằng'],
    'a poised figure holding cosmic scales and a sword, a constellation of libra behind',
  ],
  [
    'The Hanged Man',
    'eclipse',
    'THE SURRENDER OF VIEW',
    'Buông bỏ, đổi góc nhìn, tạm dừng, hy sinh',
    'Trì trệ, kháng cự, hy sinh vô ích',
    ['buông bỏ', 'góc nhìn mới', 'tạm dừng'],
    'a figure suspended upside down within a glowing solar eclipse halo, serene',
  ],
  [
    'Death',
    'eclipse',
    'THE END AND REBIRTH',
    'Kết thúc, chuyển hoá, tái sinh, buông bỏ',
    'Kháng cự thay đổi, mắc kẹt, trì hoãn',
    ['kết thúc', 'chuyển hoá', 'tái sinh'],
    'a spectral rider beneath a black-sun eclipse, roses and stars blooming in its wake',
  ],
  [
    'Temperance',
    'nebula',
    'THE ALCHEMY OF BALANCE',
    'Điều hoà, cân bằng, kiên nhẫn, dung hoà',
    'Mất cân bằng, thái quá, thiếu kiên nhẫn',
    ['điều hoà', 'cân bằng', 'ôn hoà'],
    'an angel pouring luminous stardust between two chalices across a soft nebula',
  ],
  [
    'The Devil',
    'blackhole',
    'THE CHAINS WE FORGE',
    'Ràng buộc, cám dỗ, lệ thuộc, bóng tối',
    'Giải phóng, thoát ràng buộc, tỉnh ngộ',
    ['ràng buộc', 'cám dỗ', 'lệ thuộc'],
    'a horned shadow entity above two chained figures, a devouring black hole behind',
  ],
  [
    'The Tower',
    'blackhole',
    'THE FLASH OF UPHEAVAL',
    'Đổ vỡ, biến động, thức tỉnh đột ngột, giải phóng',
    'Né tránh tai hoạ, trì hoãn sụp đổ, sợ thay đổi',
    ['biến động', 'đổ vỡ', 'thức tỉnh'],
    'a tower struck by cosmic lightning, figures falling into a starlit abyss',
  ],
  [
    'The Star',
    'star',
    'THE PROMISE OF HOPE',
    'Hy vọng, chữa lành, cảm hứng, thanh thản',
    'Mất niềm tin, nản lòng, mất kết nối',
    ['hy vọng', 'chữa lành', 'niềm tin'],
    'a figure kneeling by cosmic water pouring starlight, one great eight-pointed star above',
  ],
  [
    'The Moon',
    'moon',
    'THE LIGHT WITHIN SHADOW',
    'Ảo ảnh, tiềm thức, trực giác, lo âu',
    'Sáng tỏ, vượt sợ hãi, giải toả nhầm lẫn',
    ['ảo ảnh', 'tiềm thức', 'mộng mị'],
    'a full moon with a serene face over a starlit path between two towers, a wolf and a hound',
  ],
  [
    'The Sun',
    'sun',
    'THE JOY OF LIGHT',
    'Niềm vui, thành công, sức sống, minh bạch',
    'Lạc quan thái quá, trì hoãn niềm vui',
    ['niềm vui', 'thành công', 'sức sống'],
    'a radiant smiling sun over a child on a white horse amid golden sunflowers of light',
  ],
  [
    'Judgement',
    'star',
    'THE CALL TO RISE',
    'Thức tỉnh, phán xét, tái sinh, ơn gọi',
    'Nghi ngờ bản thân, chối bỏ tiếng gọi',
    ['thức tỉnh', 'phán xét', 'đổi mới'],
    'figures rising with arms open toward a great trumpeting star breaking the cosmic dawn',
  ],
  [
    'The World',
    'galaxy',
    'THE COMPLETION OF ALL',
    'Hoàn thành, viên mãn, hội nhập, thành tựu',
    'Dang dở, trì hoãn, thiếu kết thúc',
    ['hoàn thành', 'viên mãn', 'trọn vẹn'],
    'a dancer within a laurel wreath of galaxies, four zodiac beasts at the corners of the cosmos',
  ],
]

// Ẩn Phụ: mỗi chất một hoạ tiết placeholder + chủ đề AI
// (export vì scripts/export-deck.ts cần element/theme để dựng deck.json cho BE)
export const SUIT_INFO: Record<
  Suit,
  { name: string; motif: PlaceholderMotif; element: string; theme: string }
> = {
  wands: {
    name: 'Wands',
    motif: 'comet',
    element: 'Fire',
    theme: 'ambition, passion and creative fire rendered as blazing comets',
  },
  cups: {
    name: 'Cups',
    motif: 'nebula',
    element: 'Water',
    theme: 'emotion, love and intuition rendered as flowing luminous nebulae',
  },
  swords: {
    name: 'Swords',
    motif: 'constellation',
    element: 'Air',
    theme: 'intellect, conflict and truth rendered as sharp star constellations',
  },
  pentacles: {
    name: 'Pentacles',
    motif: 'ringed',
    element: 'Earth',
    theme: 'work, wealth and body rendered as ringed golden planets',
  },
}

const RANKS: [num: number, label: string, roman: string][] = [
  [1, 'Ace', 'ACE'],
  [2, 'Two', 'II'],
  [3, 'Three', 'III'],
  [4, 'Four', 'IV'],
  [5, 'Five', 'V'],
  [6, 'Six', 'VI'],
  [7, 'Seven', 'VII'],
  [8, 'Eight', 'VIII'],
  [9, 'Nine', 'IX'],
  [10, 'Ten', 'X'],
  [11, 'Page', 'PAGE'],
  [12, 'Knight', 'KNIGHT'],
  [13, 'Queen', 'QUEEN'],
  [14, 'King', 'KING'],
]

// Nghĩa ngắn theo số hiệu (dùng chung 4 chất, đủ để tra cứu nhanh)
const RANK_MEANING: Record<
  number,
  { upright: string; reversed: string; keywords: string[] }
> = {
  1: { upright: 'Khởi nguồn, tiềm năng mới, cơ hội', reversed: 'Cơ hội bị bỏ lỡ, khởi đầu chệch hướng', keywords: ['khởi nguồn', 'tiềm năng'] },
  2: { upright: 'Cân bằng, lựa chọn, hợp tác', reversed: 'Mất cân bằng, do dự, chia rẽ', keywords: ['cân bằng', 'lựa chọn'] },
  3: { upright: 'Phát triển, hợp lực, mở rộng', reversed: 'Trì hoãn, thiếu phối hợp', keywords: ['phát triển', 'hợp lực'] },
  4: { upright: 'Ổn định, nền tảng, an toàn', reversed: 'Trì trệ, bám víu, bảo thủ', keywords: ['ổn định', 'nền tảng'] },
  5: { upright: 'Thử thách, xung đột, mất mát', reversed: 'Vượt khó, hoà giải, phục hồi', keywords: ['thử thách', 'xung đột'] },
  6: { upright: 'Hoà hợp, tiến bộ, tương trợ', reversed: 'Trì hoãn, mất cân đối', keywords: ['hoà hợp', 'tiến bộ'] },
  7: { upright: 'Kiên trì, đánh giá, chiến lược', reversed: 'Hoài nghi, buông xuôi', keywords: ['kiên trì', 'chiến lược'] },
  8: { upright: 'Chuyển động, nỗ lực, tiến nhanh', reversed: 'Trì trệ, phân tán, chậm trễ', keywords: ['chuyển động', 'nỗ lực'] },
  9: { upright: 'Gần đích, bền bỉ, cảnh giác', reversed: 'Kiệt sức, lo âu, phòng thủ', keywords: ['bền bỉ', 'gần đích'] },
  10: { upright: 'Hoàn tất, gánh nặng, mãn nguyện', reversed: 'Quá tải, trách nhiệm dồn nén', keywords: ['hoàn tất', 'trọn vẹn'] },
  11: { upright: 'Học hỏi, tin tức, tò mò', reversed: 'Non nớt, phân tâm, trì hoãn', keywords: ['học hỏi', 'khám phá'] },
  12: { upright: 'Hành động, dấn thân, theo đuổi', reversed: 'Bốc đồng, thiếu định hướng', keywords: ['hành động', 'dấn thân'] },
  13: { upright: 'Thấu cảm, làm chủ, chín chắn', reversed: 'Che giấu, mất cân bằng cảm xúc', keywords: ['thấu cảm', 'làm chủ'] },
  14: { upright: 'Lãnh đạo, làm chủ hoàn toàn, trách nhiệm', reversed: 'Lạm quyền, cứng nhắc, độc đoán', keywords: ['lãnh đạo', 'làm chủ'] },
}

// Chủ thể AI riêng cho TỪNG lá Ẩn Phụ — rõ ràng, khác biệt mỗi lá, nhưng LUÔN
// giữ ràng buộc con số: đếm đúng số vật thể (1..10) hoặc, với lá hình người
// (Page/Knight/Queen/King), một vật thể duy nhất gắn với ý nghĩa lá.
// Mỗi chất mang một "đạo cụ vũ trụ" hợp tông bộ bài:
//   Cups → chén tinh vân/ánh sao · Wands → gậy sao chổi rực lửa
//   Swords → kiếm ánh sao/chòm sao · Pentacles → hành tinh vàng có vành, khắc ngôi sao 5 cánh

const CUPS_SUBJECTS: Record<number, string> = {
  1: 'a single luminous chalice overflowing with a fountain of starlight and nebula mist, one radiant cup alone in the dark cosmos',
  2: 'exactly two glowing chalices facing each other, twin ribbons of nebula light arcing between them in a shared vow',
  3: 'exactly three star-filled chalices lifted together in a triangle, luminous nebula wine rising in celebration',
  4: 'a still figure gazing at three dim chalices of fading starlight while a fourth glowing chalice is offered from a drifting cosmic cloud',
  5: 'exactly five chalices beneath a cold starfield, three toppled and spilling dying stardust, two still standing full of quiet light',
  6: 'exactly six softly glowing chalices, each blooming with a small star-flower, wrapped in a warm nostalgic nebula haze',
  7: 'exactly seven chalices floating in swirling nebula mist, each holding a different glowing vision — a star, a crown, a serpent of light',
  8: 'a lone figure walking away toward the deep cosmos under twin moons, leaving eight dimming chalices arranged behind them',
  9: 'exactly nine golden chalices set in a proud satisfied arc of starlight against the cosmic dark',
  10: 'exactly ten chalices arched like a rainbow of nebula light across a peaceful starlit horizon',
  11: 'a youthful dreamer cradling a single chalice from which a luminous star-fish leaps, curious and gentle in the cosmic night',
  12: 'a graceful rider on a pale comet-steed advancing slowly, offering forward a single glowing chalice of nebula light',
  13: 'a serene celestial queen enthroned at the edge of a cosmic sea, cradling one ornate chalice brimming with swirling nebula light',
  14: 'a composed celestial king enthroned upon a turbulent star-ocean, holding one steady chalice of calm glowing light',
}

const WANDS_SUBJECTS: Record<number, string> = {
  1: 'a single blazing comet-staff igniting with the first spark of creation, one fiery wand alone in the dark cosmos',
  2: 'a figure holding exactly two flaming comet-staffs upright, gazing across a starlit void while planning a bold journey',
  3: 'a figure on a cliff of stars beside exactly three burning comet-staffs, watching distant galaxies and awaiting expansion',
  4: 'exactly four flaming comet-staffs standing as a celebratory gateway garlanded with sparks of starlight',
  5: 'exactly five comet-staffs clashing and crossing in a fiery mock-struggle of sparks against the cosmic dark',
  6: 'a triumphant rider lifting one laurel-crowned comet-staff, five more flaming staffs raised behind in a victory procession — six in all',
  7: 'a lone figure on high ground defending with one comet-staff against six flaming staffs rising from below — seven blazing wands',
  8: 'exactly eight flaming comet-staffs streaking in parallel through the starfield like swift meteors toward a distant goal',
  9: 'a weary but resolute figure leaning on one comet-staff with eight more flaming staffs standing guard behind — nine in all',
  10: 'a bent figure carrying a heavy bundle of exactly ten flaming comet-staffs across a dark starlit plain',
  11: 'a curious youth holding a single sprouting comet-staff, gazing up at its flame in the cosmic night',
  12: 'an armored rider charging on a fiery comet-steed, brandishing a single blazing staff of starfire',
  13: 'a confident celestial queen enthroned with a single flowering comet-staff, a small starry cat at her feet',
  14: 'a commanding celestial king enthroned with a single blazing comet-staff, embers of galaxies swirling around his throne',
}

const SWORDS_SUBJECTS: Record<number, string> = {
  1: 'a single upright sword of pure starlight crowned with a constellation, piercing the cosmic dark — one blade of clarity',
  2: 'a blindfolded figure holding exactly two crossed swords of starlight in tense balance beneath a crescent moon',
  3: 'exactly three constellation-swords piercing a single glowing heart-nebula as a sorrowful rain of stardust falls',
  4: 'a reclining figure in serene rest, three constellation-swords hovering above and one lying beneath — four blades of stillness',
  5: 'a figure gathering exactly five swords of starlight after a conflict while two defeated figures walk away under a stormy starfield',
  6: 'a quiet ferry gliding across a cosmic sea toward calmer stars, carrying exactly six upright swords of starlight',
  7: 'a figure slipping away carrying five constellation-swords while two remain planted behind — seven blades of stealth',
  8: 'a bound and blindfolded figure surrounded by exactly eight upright swords of starlight forming a cage of stars',
  9: 'a figure sitting up in despair beneath exactly nine constellation-swords hanging in the dark cosmic night',
  10: 'a fallen figure beneath exactly ten constellation-swords piercing downward, dawn’s first starlight breaking on the horizon',
  11: 'an alert youth wielding a single sword of starlight, stardust wind in their hair against a turbulent sky',
  12: 'a fierce rider charging headlong on a storm-steed, thrusting a single blade of starlight through rushing nebula wind',
  13: 'a discerning celestial queen enthroned holding a single upright sword of starlight, clear-eyed above the clouds of the cosmos',
  14: 'an authoritative celestial king enthroned holding a single upright sword of starlight, constellations of judgment behind him',
}

const PENTACLES_SUBJECTS: Record<number, string> = {
  1: 'a single radiant ringed golden planet engraved with a five-pointed star, offered from a cosmic cloud — one coin of opportunity',
  2: 'a figure juggling exactly two ringed golden planets linked by an infinity ribbon of starlight, balancing amid drifting nebula',
  3: 'an artisan shaping a great cosmic archway set with exactly three golden ringed planets, admired by two onlookers',
  4: 'a figure clutching exactly four ringed golden planets tightly — one crowning the head, two beneath the feet, one held to the chest',
  5: 'two weary figures passing beneath a glowing window of exactly five golden ringed planets in the cold starlit dark',
  6: 'a benefactor holding scales of starlight, distributing exactly six ringed golden planets to those in need',
  7: 'a figure leaning on a tool, contemplating a cosmic vine heavy with exactly seven ripening golden ringed planets',
  8: 'a diligent craftsman engraving exactly eight ringed golden planets one by one, each hung glowing in the cosmic dark',
  9: 'a serene figure in a starlit garden with exactly nine ringed golden planets floating around her in quiet abundance',
  10: 'a multigenerational family beneath an archway strewn with exactly ten ringed golden planets, a legacy of cosmic wealth',
  11: 'a studious youth gazing up at a single ringed golden planet held aloft, dreaming of growth in a fertile starfield',
  12: 'a steadfast rider on a slow dark steed holding a single ringed golden planet, surveying a fertile cosmic field',
  13: 'a nurturing celestial queen enthroned in a lush star-garden, cradling a single ringed golden planet',
  14: 'a prosperous celestial king enthroned amid cosmic vines and galaxies, resting a hand on a single great ringed golden planet',
}

const SUIT_SUBJECTS: Record<Suit, Record<number, string>> = {
  wands: WANDS_SUBJECTS,
  cups: CUPS_SUBJECTS,
  swords: SWORDS_SUBJECTS,
  pentacles: PENTACLES_SUBJECTS,
}

function slug(s: string) {
  return s
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

function buildDeck(): Card[] {
  const cards: Card[] = []

  MAJORS.forEach((m, i) => {
    const [name, motif, subtitle, upright, reversed, keywords, aiSubject] = m
    cards.push({
      id: `major-${String(i).padStart(2, '0')}-${slug(name)}`,
      name,
      arcana: 'major',
      number: i,
      numeral: ROMAN[i],
      motif,
      subtitle,
      upright,
      reversed,
      keywords,
      aiSubject,
    })
  })

  ;(Object.keys(SUIT_INFO) as Suit[]).forEach((suit) => {
    const info = SUIT_INFO[suit]
    RANKS.forEach(([num, label, roman]) => {
      const rank = RANK_MEANING[num]
      const name = `${label} of ${info.name}`
      cards.push({
        id: `${suit}-${String(num).padStart(2, '0')}`,
        name,
        arcana: 'minor',
        suit,
        number: num,
        numeral: roman,
        motif: info.motif,
        subtitle: `${info.name.toUpperCase()} · ${info.element.toUpperCase()}`,
        upright: rank.upright,
        reversed: rank.reversed,
        keywords: [...rank.keywords, info.element.toLowerCase()],
        aiSubject:
          SUIT_SUBJECTS[suit]?.[num] ??
          `the ${label} of ${info.name}, ${info.theme}, symbolizing ${rank.keywords.join(' and ')}`,
      })
    })
  })

  return cards
}

export const CARDS: Card[] = buildDeck()

// Tra ngược từ id → lá. Backend bốc bài và chỉ trả về card_id, frontend dùng
// map này để dựng lại lá đầy đủ.
export const CARD_BY_ID: Map<string, Card> = new Map(CARDS.map((c) => [c.id, c]))
