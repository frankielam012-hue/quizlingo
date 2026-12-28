// Built-in original English question bank for Quizlingo v1.
// Every item was written for this space: no textbook, school-paper or
// DSE past-paper text is reproduced. The bank lives in code (not seed
// rows) so it travels with the open-source template; new subjects add a
// new bank file and a subject entry, no schema change needed.

export type Skill = "vocab" | "grammar" | "reading" | "writing" | "listening" | "integrated";
export type QType =
  | "mcq"
  | "fill"
  | "cloze"
  | "error"
  | "matching"
  | "ordering"
  | "short"
  | "writing"
  | "listening";

export interface BankQuestion {
  key: string;
  subject: string;
  skill: Skill;
  qtype: QType;
  level: 1 | 2 | 3;
  prompt: string;
  passage?: string;
  audioKey?: string;
  transcript?: string;
  options?: string[];
  pairs?: [string, string][];
  words?: string[];
  /** Correct option text / fill answer / ordered sentence / model answer. */
  answer: string;
  accept?: string[];
  /** For short answers: any of these keyword groups must appear. */
  keywords?: string[];
  explanationEn: string;
  explanationZh: string;
}

const q = (item: BankQuestion): BankQuestion => item;

export const BUILTIN_BANK: BankQuestion[] = [
  // ---------- Vocabulary ----------
  q({
    key: "vocab-mcq-01", subject: "english", skill: "vocab", qtype: "mcq", level: 1,
    prompt: "The train was so ______ that I could hardly move my arms.",
    options: ["crowded", "empty", "silent", "tidy"],
    answer: "crowded",
    explanationEn: "\"Crowded\" means full of people, which fits a train where you cannot move.",
    explanationZh: "「crowded」解作擠迫，同「郁唔到手臂」嘅情境吻合。",
  }),
  q({
    key: "vocab-mcq-02", subject: "english", skill: "vocab", qtype: "mcq", level: 2,
    prompt: "Because of the typhoon, the school decided to ______ the picnic until next week.",
    options: ["put off", "put on", "put up", "put out"],
    answer: "put off",
    explanationEn: "\"Put off\" means to postpone something to a later time.",
    explanationZh: "「put off」解作延期；「put on」係著衫／上演，「put out」係撲熄。",
  }),
  q({
    key: "vocab-mcq-03", subject: "english", skill: "vocab", qtype: "mcq", level: 2,
    prompt: "Which word is closest in meaning to \"essential\"?",
    options: ["necessary", "ordinary", "expensive", "temporary"],
    answer: "necessary",
    explanationEn: "\"Essential\" means absolutely necessary.",
    explanationZh: "「essential」解作必需嘅，同「necessary」意思最接近。",
  }),
  q({
    key: "vocab-mcq-04", subject: "english", skill: "vocab", qtype: "mcq", level: 3,
    prompt: "The new policy aims to ______ students from using phones during lessons.",
    options: ["discourage", "encourage", "persuade", "remind"],
    answer: "discourage",
    explanationEn: "\"Discourage somebody from doing something\" is the correct pattern.",
    explanationZh: "「discourage somebody from doing something」係固定配搭，解作勸阻某人做某事。",
  }),
  q({
    key: "vocab-fill-01", subject: "english", skill: "vocab", qtype: "fill", level: 1,
    prompt: "Fill in the blank with a suitable word: \"Please ______ your homework before Friday.\" (hand in / submit)",
    answer: "submit",
    accept: ["hand in", "submit"],
    explanationEn: "Both \"submit\" and \"hand in\" mean to give your homework to the teacher.",
    explanationZh: "「submit」同「hand in」都解作交功課。",
  }),
  q({
    key: "vocab-fill-02", subject: "english", skill: "vocab", qtype: "fill", level: 2,
    prompt: "Fill in the blank: \"Regular exercise can ______ your health and mood.\" (improve)",
    answer: "improve",
    accept: ["improve", "boost", "enhance"],
    explanationEn: "\"Improve\" means to make something better.",
    explanationZh: "「improve」解作改善，運動可以改善健康同心情。",
  }),
  q({
    key: "vocab-match-01", subject: "english", skill: "vocab", qtype: "matching", level: 1,
    prompt: "Match each word with its meaning.",
    pairs: [
      ["borrow", "take something and return it later"],
      ["lend", "give something for a short time"],
      ["return", "give something back"],
      ["keep", "not give something back"],
    ],
    answer: "",
    explanationEn: "You borrow from someone, lend to someone, return what you borrowed, and keep what you do not return.",
    explanationZh: "borrow 係借入，lend 係借出，return 係歸還，keep 係保留唔還。",
  }),
  q({
    key: "vocab-match-02", subject: "english", skill: "vocab", qtype: "matching", level: 2,
    prompt: "Match each phrasal verb with its meaning.",
    pairs: [
      ["look after", "take care of"],
      ["look for", "try to find"],
      ["look forward to", "wait happily for"],
      ["look up", "search for information"],
    ],
    answer: "",
    explanationEn: "These four \"look\" phrasal verbs are common in exams; learn them as whole units.",
    explanationZh: "呢四個 look 片語動詞考試好常見，要成組記。",
  }),
  q({
    key: "vocab-mcq-05", subject: "english", skill: "vocab", qtype: "mcq", level: 3,
    prompt: "His argument was ______ because he gave no evidence to support it.",
    options: ["unconvincing", "convincing", "persuasive", "reasonable"],
    answer: "unconvincing",
    explanationEn: "Without evidence, an argument fails to convince, so it is unconvincing.",
    explanationZh: "冇證據支持嘅論點唔能夠說服人，所以係「unconvincing」。",
  }),
  q({
    key: "vocab-short-01", subject: "english", skill: "vocab", qtype: "short", level: 2,
    prompt: "Write ONE sentence using the word \"although\" about studying on the train.",
    answer: "Example: Although the train was noisy, I finished my vocabulary revision.",
    keywords: ["although"],
    explanationEn: "\"Although\" introduces a contrast and is followed by a full clause.",
    explanationZh: "「although」用嚟表達對比，後面要跟完整句子。",
  }),

  // ---------- Grammar ----------
  q({
    key: "gram-mcq-01", subject: "english", skill: "grammar", qtype: "mcq", level: 1,
    prompt: "She ______ to school by bus every day.",
    options: ["goes", "go", "going", "gone"],
    answer: "goes",
    explanationEn: "With \"she\" in the present simple, the verb takes -es: goes.",
    explanationZh: "主語係 she，現在簡單式動詞要加 -es，所以係 goes。",
  }),
  q({
    key: "gram-mcq-02", subject: "english", skill: "grammar", qtype: "mcq", level: 2,
    prompt: "I have lived in Hong Kong ______ 2018.",
    options: ["since", "for", "from", "until"],
    answer: "since",
    explanationEn: "Use \"since\" with a point in time (2018) and \"for\" with a length of time.",
    explanationZh: "「since」跟時間點（2018），「for」跟一段時間長度。",
  }),
  q({
    key: "gram-mcq-03", subject: "english", skill: "grammar", qtype: "mcq", level: 2,
    prompt: "If it ______ tomorrow, we will stay at home.",
    options: ["rains", "will rain", "rained", "would rain"],
    answer: "rains",
    explanationEn: "In a first conditional, use present simple after \"if\" and \"will\" in the main clause.",
    explanationZh: "第一類條件句：if 後用現在簡單式，主句用 will。",
  }),
  q({
    key: "gram-mcq-04", subject: "english", skill: "grammar", qtype: "mcq", level: 3,
    prompt: "The report ______ by the students last week.",
    options: ["was written", "wrote", "has write", "is writing"],
    answer: "was written",
    explanationEn: "\"Last week\" is past time and the report receives the action, so use past passive: was written.",
    explanationZh: "「last week」係過去時間，報告係被寫，所以用過去被動式 was written。",
  }),
  q({
    key: "gram-mcq-05", subject: "english", skill: "grammar", qtype: "mcq", level: 3,
    prompt: "Hardly ______ the bell rung when the students rushed out.",
    options: ["had", "has", "did", "was"],
    answer: "had",
    explanationEn: "\"Hardly had ... when ...\" shows one past event happened just before another.",
    explanationZh: "「Hardly had ... when ...」表示一件事剛發生，另一件事隨即發生。",
  }),
  q({
    key: "gram-fill-01", subject: "english", skill: "grammar", qtype: "fill", level: 1,
    prompt: "Fill in the blank with the correct form of \"be\": \"There ______ many students in the hall yesterday.\"",
    answer: "were",
    accept: ["were"],
    explanationEn: "\"Many students\" is plural and \"yesterday\" is past, so use \"were\".",
    explanationZh: "主語係眾數又係過去時間，所以用 were。",
  }),
  q({
    key: "gram-fill-02", subject: "english", skill: "grammar", qtype: "fill", level: 2,
    prompt: "Fill in the blank: \"He is interested ______ learning Japanese.\" (preposition)",
    answer: "in",
    accept: ["in"],
    explanationEn: "The pattern is \"be interested in doing something\".",
    explanationZh: "固定配搭係「be interested in + -ing」。",
  }),
  q({
    key: "gram-fill-03", subject: "english", skill: "grammar", qtype: "fill", level: 2,
    prompt: "Fill in the blank with the correct form of \"study\": \"She ______ English for two hours last night.\"",
    answer: "studied",
    accept: ["studied"],
    explanationEn: "\"Last night\" needs past tense: study → studied.",
    explanationZh: "「last night」要用過去式，study 變 studied。",
  }),
  q({
    key: "gram-error-01", subject: "english", skill: "grammar", qtype: "error", level: 1,
    prompt: "Choose the correct sentence.",
    options: [
      "He don't like coffee.",
      "He doesn't like coffee.",
      "He doesn't likes coffee.",
      "He not like coffee.",
    ],
    answer: "He doesn't like coffee.",
    explanationEn: "With \"he\", use \"doesn't\" + base verb.",
    explanationZh: "主語 he 要用 doesn't，後面動詞用原形。",
  }),
  q({
    key: "gram-error-02", subject: "english", skill: "grammar", qtype: "error", level: 2,
    prompt: "Choose the correct sentence.",
    options: [
      "I look forward to see you.",
      "I look forward to seeing you.",
      "I look forward see you.",
      "I looking forward to see you.",
    ],
    answer: "I look forward to seeing you.",
    explanationEn: "In \"look forward to\", \"to\" is a preposition, so use the -ing form.",
    explanationZh: "「look forward to」入面嘅 to 係介詞，後面要用 -ing。",
  }),
  q({
    key: "gram-error-03", subject: "english", skill: "grammar", qtype: "error", level: 3,
    prompt: "Choose the correct sentence.",
    options: [
      "The number of students are increasing.",
      "The number of students is increasing.",
      "The number of students were increasing yesterday now.",
      "The number of students be increasing.",
    ],
    answer: "The number of students is increasing.",
    explanationEn: "\"The number of\" is singular, so the verb is \"is\".",
    explanationZh: "「the number of」係單數概念，動詞用 is。",
  }),
  q({
    key: "gram-order-01", subject: "english", skill: "grammar", qtype: "ordering", level: 1,
    prompt: "Put the words in the correct order.",
    words: ["library", "to", "goes", "She", "the", "every", "Saturday"],
    answer: "She goes to the library every Saturday",
    explanationEn: "Subject + verb + place + time: She goes to the library every Saturday.",
    explanationZh: "次序係主語＋動詞＋地點＋時間。",
  }),
  q({
    key: "gram-order-02", subject: "english", skill: "grammar", qtype: "ordering", level: 2,
    prompt: "Put the words in the correct order.",
    words: ["finished", "had", "before", "I", "homework", "my", "dinner"],
    answer: "I had finished my homework before dinner",
    explanationEn: "Past perfect \"had finished\" shows the homework was done before dinner.",
    explanationZh: "過去完成式 had finished 表示食晚飯之前已經做完功課。",
  }),
  q({
    key: "gram-order-03", subject: "english", skill: "grammar", qtype: "ordering", level: 3,
    prompt: "Put the words in the correct order.",
    words: ["only", "Not", "he", "also", "but", "sing", "can", "dance"],
    answer: "Not only can he sing but also dance",
    explanationEn: "\"Not only\" at the start of a sentence causes inversion: can he.",
    explanationZh: "「Not only」放句首要倒裝：can he。",
  }),

  // ---------- Cloze ----------
  q({
    key: "cloze-01", subject: "english", skill: "grammar", qtype: "cloze", level: 2,
    passage:
      "Many students spend a long time travelling to school every day. Instead of wasting this time, some of them (1) ______ English words on the train. With a phone, they can (2) ______ short quizzes and check their answers at once. If they keep this habit, their English will (3) ______ improve, and the journey will feel much (4) ______.",
    prompt: "Choose the best word for blank (1).",
    options: ["revise", "revises", "revised", "revising"],
    answer: "revise",
    explanationEn: "The subject \"some of them\" is plural, so use the base form \"revise\".",
    explanationZh: "主語係眾數，動詞用原形 revise。",
  }),
  q({
    key: "cloze-02", subject: "english", skill: "grammar", qtype: "cloze", level: 2,
    passage:
      "Many students spend a long time travelling to school every day. Instead of wasting this time, some of them revise English words on the train. With a phone, they can (2) ______ short quizzes and check their answers at once. If they keep this habit, their English will (3) ______ improve, and the journey will feel much (4) ______.",
    prompt: "Choose the best word for blank (2).",
    options: ["do", "make", "take up", "put"],
    answer: "do",
    explanationEn: "The collocation is \"do a quiz\".",
    explanationZh: "固定配搭係「do a quiz」。",
  }),
  q({
    key: "cloze-03", subject: "english", skill: "grammar", qtype: "cloze", level: 2,
    passage:
      "Many students spend a long time travelling to school every day. Instead of wasting this time, some of them revise English words on the train. With a phone, they can do short quizzes and check their answers at once. If they keep this habit, their English will (3) ______ improve, and the journey will feel much (4) ______.",
    prompt: "Choose the best word for blank (3).",
    options: ["gradually", "sudden", "gradual", "hardly"],
    answer: "gradually",
    explanationEn: "An adverb is needed to modify \"improve\": gradually improve.",
    explanationZh: "修飾動詞 improve 要用副詞 gradually。",
  }),
  q({
    key: "cloze-04", subject: "english", skill: "grammar", qtype: "cloze", level: 1,
    passage:
      "Many students spend a long time travelling to school every day. Instead of wasting this time, some of them revise English words on the train. With a phone, they can do short quizzes and check their answers at once. If they keep this habit, their English will gradually improve, and the journey will feel much (4) ______.",
    prompt: "Choose the best word for blank (4).",
    options: ["shorter", "short", "shortest", "shortly"],
    answer: "shorter",
    explanationEn: "\"Much\" + comparative: much shorter.",
    explanationZh: "「much」後面跟比較級 shorter。",
  }),

  // ---------- Reading ----------
  q({
    key: "read-01", subject: "english", skill: "reading", qtype: "mcq", level: 2,
    passage:
      "When Mei-ling started secondary school, her bus journey took forty minutes each way. At first she only listened to music. One day, her English teacher suggested using the journey for \"micro-learning\": ten new words a day, reviewed the next morning. After three months, Mei-ling had learned about six hundred words without studying longer at home. \"The secret is not studying harder,\" she says. \"It is studying a little, every single day.\"",
    prompt: "What is \"micro-learning\" in the passage?",
    options: [
      "Learning a small amount regularly in short periods",
      "Learning with a microscope",
      "Studying only before examinations",
      "Listening to music while studying",
    ],
    answer: "Learning a small amount regularly in short periods",
    explanationEn: "The passage defines it through the example: ten words a day, reviewed the next morning.",
    explanationZh: "文章用例子解釋：每日學十個字，第二朝重溫，即係短時間小量學習。",
  }),
  q({
    key: "read-02", subject: "english", skill: "reading", qtype: "mcq", level: 2,
    passage:
      "When Mei-ling started secondary school, her bus journey took forty minutes each way. At first she only listened to music. One day, her English teacher suggested using the journey for \"micro-learning\": ten new words a day, reviewed the next morning. After three months, Mei-ling had learned about six hundred words without studying longer at home. \"The secret is not studying harder,\" she says. \"It is studying a little, every single day.\"",
    prompt: "How many words had Mei-ling learned after three months?",
    options: ["About 600", "About 60", "About 6,000", "About 40"],
    answer: "About 600",
    explanationEn: "The passage says \"about six hundred words\".",
    explanationZh: "文章寫明大約六百個字。",
  }),
  q({
    key: "read-03", subject: "english", skill: "reading", qtype: "short", level: 2,
    passage:
      "When Mei-ling started secondary school, her bus journey took forty minutes each way. At first she only listened to music. One day, her English teacher suggested using the journey for \"micro-learning\": ten new words a day, reviewed the next morning. After three months, Mei-ling had learned about six hundred words without studying longer at home. \"The secret is not studying harder,\" she says. \"It is studying a little, every single day.\"",
    prompt: "In your own words, what is Mei-ling's secret to success?",
    answer: "Studying a little every day (consistency), rather than studying harder in long sessions.",
    keywords: ["every day", "little", "consisten", "regular", "daily", "small"],
    explanationEn: "She says the secret is studying a little every single day.",
    explanationZh: "佢嘅秘訣係每日學少少，持之以恆。",
  }),
  q({
    key: "read-04", subject: "english", skill: "reading", qtype: "mcq", level: 3,
    passage:
      "City planners once believed that wider roads would solve traffic jams. Experience has shown the opposite: when roads become wider, more people choose to drive, and congestion soon returns. This is why many cities now invest in frequent, comfortable public transport instead. The lesson is simple — people respond to convenience. Make the bus faster than the car, and passengers will come.",
    prompt: "According to the passage, why do wider roads fail to solve traffic jams?",
    options: [
      "More people choose to drive, so congestion returns",
      "Roads are too expensive to build",
      "Drivers dislike wide roads",
      "Buses become slower on wide roads",
    ],
    answer: "More people choose to drive, so congestion returns",
    explanationEn: "The passage states that wider roads attract more drivers and congestion returns.",
    explanationZh: "文章指出路闊咗會吸引更多人揸車，塞車好快返嚟。",
  }),
  q({
    key: "read-05", subject: "english", skill: "reading", qtype: "mcq", level: 3,
    passage:
      "City planners once believed that wider roads would solve traffic jams. Experience has shown the opposite: when roads become wider, more people choose to drive, and congestion soon returns. This is why many cities now invest in frequent, comfortable public transport instead. The lesson is simple — people respond to convenience. Make the bus faster than the car, and passengers will come.",
    prompt: "What does the writer suggest cities should do?",
    options: [
      "Invest in frequent, comfortable public transport",
      "Build even wider roads",
      "Ban all private cars immediately",
      "Make buses slower than cars",
    ],
    answer: "Invest in frequent, comfortable public transport",
    explanationEn: "The writer supports investing in public transport that is faster and more convenient.",
    explanationZh: "作者支持投資班次密又舒服嘅公共交通。",
  }),
  q({
    key: "read-06", subject: "english", skill: "reading", qtype: "short", level: 3,
    passage:
      "City planners once believed that wider roads would solve traffic jams. Experience has shown the opposite: when roads become wider, more people choose to drive, and congestion soon returns. This is why many cities now invest in frequent, comfortable public transport instead. The lesson is simple — people respond to convenience. Make the bus faster than the car, and passengers will come.",
    prompt: "What does \"people respond to convenience\" mean in this passage?",
    answer: "People choose whichever way of travelling is easier and faster for them.",
    keywords: ["easier", "faster", "convenien", "choose", "comfortable"],
    explanationEn: "People pick the travel option that is most convenient for them.",
    explanationZh: "意思係人會揀最方便快捷嘅出行方式。",
  }),
  q({
    key: "read-07", subject: "english", skill: "reading", qtype: "mcq", level: 1,
    passage:
      "Tom joined the school football team in September. He practised every Tuesday and Thursday after school. At first, he could not kick the ball very far. By December, he scored his first goal in a match against another school. His coach said, \"You improved because you never gave up.\"",
    prompt: "When did Tom score his first goal?",
    options: ["In December", "In September", "Every Tuesday", "After school"],
    answer: "In December",
    explanationEn: "The passage says \"By December, he scored his first goal\".",
    explanationZh: "文章話佢十二月入咗第一球。",
  }),
  q({
    key: "read-08", subject: "english", skill: "reading", qtype: "mcq", level: 1,
    passage:
      "Tom joined the school football team in September. He practised every Tuesday and Thursday after school. At first, he could not kick the ball very far. By December, he scored his first goal in a match against another school. His coach said, \"You improved because you never gave up.\"",
    prompt: "Why did Tom improve, according to his coach?",
    options: [
      "Because he never gave up",
      "Because he bought new shoes",
      "Because the other team was weak",
      "Because he practised only once",
    ],
    answer: "Because he never gave up",
    explanationEn: "The coach's exact words give the reason.",
    explanationZh: "教練親口講：因為佢冇放棄。",
  }),
];

// ---------- Listening (recorded scripts shipped as audio assets) ----------
const LISTENING: BankQuestion[] = [
  q({
    key: "listen-library-01", subject: "english", skill: "listening", qtype: "listening", level: 1,
    audioKey: "library",
    transcript:
      "Good morning, students. This is a reminder from the school library. From today, the library will stay open until seven o'clock in the evening on school days, so you will have more time to finish your reading projects. Please remember that reference books must be returned within three days. If you need help finding a book, ask Miss Chan at the front desk. Thank you.",
    prompt: "Until what time will the library stay open on school days?",
    options: ["Seven o'clock in the evening", "Six o'clock in the evening", "Three o'clock in the afternoon", "Seven o'clock in the morning"],
    answer: "Seven o'clock in the evening",
    explanationEn: "The announcement says the library will stay open until seven o'clock in the evening.",
    explanationZh: "廣播話圖書館會開到夜晚七點。",
  }),
  q({
    key: "listen-library-02", subject: "english", skill: "listening", qtype: "listening", level: 2,
    audioKey: "library",
    transcript:
      "Good morning, students. This is a reminder from the school library. From today, the library will stay open until seven o'clock in the evening on school days, so you will have more time to finish your reading projects. Please remember that reference books must be returned within three days. If you need help finding a book, ask Miss Chan at the front desk. Thank you.",
    prompt: "What must students do within three days?",
    options: ["Return reference books", "Finish reading projects", "Ask Miss Chan for help", "Borrow new books"],
    answer: "Return reference books",
    explanationEn: "\"Reference books must be returned within three days.\"",
    explanationZh: "參考書要喺三日內歸還。",
  }),
  q({
    key: "listen-sports-01", subject: "english", skill: "listening", qtype: "listening", level: 2,
    audioKey: "sportsday",
    transcript:
      "Attention, please. Because of the heavy rain expected tomorrow morning, Sports Day will be postponed until next Friday. All running events will take place at the same time and at the same stadium. Students who have already bought tickets for the shuttle bus do not need to buy new ones. Please check the school website tonight for any further updates.",
    prompt: "Why will Sports Day be postponed?",
    options: ["Heavy rain is expected", "The stadium is closed", "Too few students joined", "The shuttle bus broke down"],
    answer: "Heavy rain is expected",
    explanationEn: "The announcement gives heavy rain tomorrow morning as the reason.",
    explanationZh: "原因係預計聽朝會落大雨。",
  }),
  q({
    key: "listen-sports-02", subject: "english", skill: "listening", qtype: "listening", level: 2,
    audioKey: "sportsday",
    transcript:
      "Attention, please. Because of the heavy rain expected tomorrow morning, Sports Day will be postponed until next Friday. All running events will take place at the same time and at the same stadium. Students who have already bought tickets for the shuttle bus do not need to buy new ones. Please check the school website tonight for any further updates.",
    prompt: "What should students do tonight?",
    options: ["Check the school website", "Buy new shuttle bus tickets", "Practise running", "Call the stadium"],
    answer: "Check the school website",
    explanationEn: "\"Please check the school website tonight for any further updates.\"",
    explanationZh: "今晚要上學校網站睇最新消息。",
  }),
  q({
    key: "listen-train-01", subject: "english", skill: "listening", qtype: "listening", level: 1,
    audioKey: "train",
    transcript:
      "Good afternoon, passengers. The next train to Central is delayed by about ten minutes because of a signal problem at Admiralty Station. If you are in a hurry, you may change to the Island Line at the next station. We apologise for the inconvenience and thank you for your patience.",
    prompt: "How long is the train delayed?",
    options: ["About ten minutes", "About two minutes", "About an hour", "It is not delayed"],
    answer: "About ten minutes",
    explanationEn: "The train is \"delayed by about ten minutes\".",
    explanationZh: "列車延誤大約十分鐘。",
  }),
  q({
    key: "listen-train-02", subject: "english", skill: "listening", qtype: "listening", level: 2,
    audioKey: "train",
    transcript:
      "Good afternoon, passengers. The next train to Central is delayed by about ten minutes because of a signal problem at Admiralty Station. If you are in a hurry, you may change to the Island Line at the next station. We apologise for the inconvenience and thank you for your patience.",
    prompt: "What caused the delay?",
    options: ["A signal problem", "Heavy rain", "Too many passengers", "A broken door"],
    answer: "A signal problem",
    explanationEn: "The cause was \"a signal problem at Admiralty Station\".",
    explanationZh: "延誤原因係金鐘站訊號故障。",
  }),
  q({
    key: "listen-club-01", subject: "english", skill: "listening", qtype: "listening", level: 2,
    audioKey: "club",
    transcript:
      "Hi, this is Karen from the English Drama Club. I'm calling to tell you that our practice this Thursday will move from the school hall to Room two zero four, because another class is using the hall for an exam. Please bring your scripts and arrive by four fifteen. If you cannot come, send me a message before Wednesday night. See you there.",
    prompt: "Where will the drama practice be held this Thursday?",
    options: ["Room 204", "The school hall", "Room 240", "The library"],
    answer: "Room 204",
    explanationEn: "Practice moves \"from the school hall to Room two zero four\".",
    explanationZh: "練習改去 204 室。",
  }),
  q({
    key: "listen-club-02", subject: "english", skill: "listening", qtype: "listening", level: 3,
    audioKey: "club",
    transcript:
      "Hi, this is Karen from the English Drama Club. I'm calling to tell you that our practice this Thursday will move from the school hall to Room two zero four, because another class is using the hall for an exam. Please bring your scripts and arrive by four fifteen. If you cannot come, send me a message before Wednesday night. See you there.",
    prompt: "What should members do if they cannot come?",
    options: [
      "Send Karen a message before Wednesday night",
      "Arrive by four fifteen",
      "Bring their scripts",
      "Use the hall for an exam",
    ],
    answer: "Send Karen a message before Wednesday night",
    explanationEn: "\"If you cannot come, send me a message before Wednesday night.\"",
    explanationZh: "嚟唔到要喺星期三晚之前訊息通知 Karen。",
  }),
];

// ---------- Writing ----------
const WRITING: BankQuestion[] = [
  q({
    key: "write-01", subject: "english", skill: "writing", qtype: "writing", level: 1,
    prompt:
      "Write 60–80 words about your journey to school. Say how you travel, how long it takes, and one thing you like or dislike about it.",
    answer:
      "A good answer states the transport, the journey time, and a clear like/dislike with a reason, in connected sentences with basic linking words (first, then, because, so).",
    keywords: ["transport and journey time", "a like or dislike with a reason", "linking words"],
    explanationEn: "Cover all three points and link your sentences; do not write a list.",
    explanationZh: "要答齊三點，用連接詞連貫成段，唔好寫成清單。",
  }),
  q({
    key: "write-02", subject: "english", skill: "writing", qtype: "writing", level: 2,
    prompt:
      "Your school magazine is collecting opinions: \"Should students be allowed to use phones for learning during lessons?\" Write 100–130 words giving your opinion with two reasons and an example.",
    answer:
      "A good answer states a clear position in the first paragraph, gives two developed reasons, supports one with a concrete example, and ends with a short conclusion.",
    keywords: ["clear position", "two reasons", "an example", "conclusion"],
    explanationEn: "State your view early, develop two reasons, and support one with an example.",
    explanationZh: "開頭表明立場，兩個理由要發展，其中一個要有例子支持。",
  }),
  q({
    key: "write-03", subject: "english", skill: "writing", qtype: "writing", level: 3,
    prompt:
      "Write a letter to the editor (150–180 words) about students' heavy homework load. Describe the problem, its effects, and suggest one practical solution.",
    answer:
      "A strong letter uses a formal tone, describes the problem with specific detail, explains effects on students, proposes a realistic solution, and closes politely.",
    keywords: ["formal tone", "problem described", "effects explained", "practical solution"],
    explanationEn: "Keep a formal tone and move from problem to effects to a workable solution.",
    explanationZh: "保持正式語氣，由問題講到影響，再提出可行解決方法。",
  }),
  q({
    key: "write-04", subject: "english", skill: "writing", qtype: "writing", level: 2,
    prompt:
      "Write the opening paragraph (50–70 words) of a story that begins: \"The last train had already left when Anna reached the platform.\"",
    answer:
      "A good opening sets the scene, shows Anna's feelings, and creates a problem or mystery that makes the reader want to continue.",
    keywords: ["scene setting", "character feelings", "a problem or hook"],
    explanationEn: "Set the scene, show feelings, and end with a hook.",
    explanationZh: "交代場景、人物感受，最後留一個懸念。",
  }),
];

// ---------- Integrated skills ----------
const INTEGRATED: BankQuestion[] = [
  q({
    key: "int-01", subject: "english", skill: "integrated", qtype: "mcq", level: 2,
    passage:
      "NOTICE — English Week (12–16 May). Monday: Vocabulary Quiz (Hall, lunch time). Wednesday: Storytelling Competition (Library, 4 pm). Friday: English Song Contest (Hall, 3:30 pm). Sign up at the English Corner before 9 May. Prizes for the top three in each event!",
    prompt: "Where is the Storytelling Competition held?",
    options: ["In the library", "In the hall", "At the English Corner", "In the classroom"],
    answer: "In the library",
    explanationEn: "The notice lists the Storytelling Competition at the Library at 4 pm on Wednesday.",
    explanationZh: "通告寫明講故事比賽喺圖書館舉行。",
  }),
  q({
    key: "int-02", subject: "english", skill: "integrated", qtype: "mcq", level: 2,
    passage:
      "NOTICE — English Week (12–16 May). Monday: Vocabulary Quiz (Hall, lunch time). Wednesday: Storytelling Competition (Library, 4 pm). Friday: English Song Contest (Hall, 3:30 pm). Sign up at the English Corner before 9 May. Prizes for the top three in each event!",
    prompt: "What must students do before 9 May if they want to join?",
    options: ["Sign up at the English Corner", "Win a prize", "Practise a song", "Go to the library"],
    answer: "Sign up at the English Corner",
    explanationEn: "\"Sign up at the English Corner before 9 May.\"",
    explanationZh: "要喺 5 月 9 日之前去英文角報名。",
  }),
  q({
    key: "int-03", subject: "english", skill: "integrated", qtype: "short", level: 2,
    passage:
      "From: Mr Lee (Class Teacher). To: All Form 4 students. The class picnic planned for Saturday will move to the school hall if it rains. Please bring your own lunch and a water bottle. We will meet at the school gate at 8:45 am. Do not be late, as the coach will leave at 9:00 sharp.",
    prompt: "Your friend asks: \"What time must we arrive, and why?\" Answer in one sentence using information from the email.",
    answer: "We must arrive at the school gate by 8:45 am because the coach leaves at 9:00 sharp.",
    keywords: ["8:45", "coach", "9:00"],
    explanationEn: "Combine the meeting time and the reason in one sentence.",
    explanationZh: "將集合時間同原因合併成一句。",
  }),
  q({
    key: "int-04", subject: "english", skill: "integrated", qtype: "mcq", level: 3,
    passage:
      "Survey results: 200 students were asked how they revise English. 46% use apps on their phones, 28% read English books, 16% watch English videos, and 10% attend tutorial classes. Among app users, most said short daily quizzes helped them remember words better than long weekend sessions.",
    prompt: "Which statement is TRUE according to the survey?",
    options: [
      "Nearly half of the students use apps to revise English",
      "Most students attend tutorial classes",
      "Reading books is the most popular method",
      "App users prefer long weekend sessions",
    ],
    answer: "Nearly half of the students use apps to revise English",
    explanationEn: "46% is nearly half, and app users preferred short daily quizzes.",
    explanationZh: "46% 接近一半；用 app 嘅學生鍾意每日短測驗多過週末長溫習。",
  }),
  q({
    key: "int-05", subject: "english", skill: "integrated", qtype: "short", level: 3,
    passage:
      "Survey results: 200 students were asked how they revise English. 46% use apps on their phones, 28% read English books, 16% watch English videos, and 10% attend tutorial classes. Among app users, most said short daily quizzes helped them remember words better than long weekend sessions.",
    prompt: "How many students watch English videos to revise? Show your calculation.",
    answer: "16% of 200 = 32 students.",
    keywords: ["32"],
    explanationEn: "16% of 200 students is 32.",
    explanationZh: "200 人嘅 16% 係 32 人。",
  }),
  q({
    key: "int-06", subject: "english", skill: "integrated", qtype: "error", level: 2,
    prompt: "You are proofreading a school notice. Choose the correct version.",
    options: [
      "All students must to wear school uniform on Monday.",
      "All students must wear school uniform on Monday.",
      "All students must wearing school uniform on Monday.",
      "All students must wears school uniform on Monday.",
    ],
    answer: "All students must wear school uniform on Monday.",
    explanationEn: "After the modal \"must\", use the base form of the verb.",
    explanationZh: "情態動詞 must 後面用動詞原形。",
  }),
];

BUILTIN_BANK.push(...LISTENING, ...WRITING, ...INTEGRATED);

export const SKILLS: { id: Skill; zh: string; en: string }[] = [
  { id: "vocab", zh: "生字", en: "Vocabulary" },
  { id: "grammar", zh: "文法", en: "Grammar" },
  { id: "reading", zh: "閱讀", en: "Reading" },
  { id: "writing", zh: "寫作", en: "Writing" },
  { id: "listening", zh: "聆聽", en: "Listening" },
  { id: "integrated", zh: "綜合能力", en: "Integrated Skills" },
];

export const SUBJECTS: { id: string; zh: string; en: string; available: boolean }[] = [
  { id: "english", zh: "英文", en: "English", available: true },
  { id: "chinese", zh: "中文", en: "Chinese", available: false },
  { id: "maths", zh: "數學", en: "Mathematics", available: false },
  { id: "science", zh: "科學", en: "Science", available: false },
  { id: "humanities", zh: "人文學科", en: "Humanities", available: false },
];
