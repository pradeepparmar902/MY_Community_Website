/**
 * Page configurations for Community Portal scaffold pages.
 * Each page automatically includes bilingual sections, Our Team hierarchy linkage,
 * tag-linked Photo & Video Gallery, and Access-Control-gated Admin Setup.
 */

export const COMMUNITY_SCAFFOLD_PAGES = {
  education: {
    portalId: "education",
    permissionId: "education",
    icon: "🎓",
    titleEn: "Education",
    titleGu: "શિક્ષણ વિભાગ",
    subtitleEn:
      "Scholarships, student felicitation (Gun Gaurav Puraskar), career guidance, and educational initiatives for community youth.",
    subtitleGu:
      "શિષ્યવૃત્તિ, વિદ્યાર્થી ગુણ ગૌરવ પુરસ્કાર, કારકિર્દી માર્ગદર્શન અને સમાજના યુવાનો માટે શૈક્ષણિક પહેલ.",
    sections: [
      {
        id: "overview",
        labelEn: "Programs & Scholarships",
        labelGu: "કાર્યક્રમો અને શિષ્યવૃત્તિ",
        cards: [
          {
            icon: "🏆",
            titleEn: "Megh Vidyarthi Gun Gaurav Puraskar",
            titleGu: "મેઘ વિદ્યાર્થી ગુણ ગૌરવ પુરસ્કાર",
            descEn:
              "Annual felicitation honoring meritorious students across school, college, and professional examinations.",
            descGu:
              "શાળા, કોલેજ અને ઉચ્ચ શિક્ષણમાં શ્રેષ્ઠ પ્રદર્શન કરનાર તેજસ્વી વિદ્યાર્થીઓનું વાર્ષિક સન્માન.",
            bulletsEn: [
              "SSC, HSC, Graduation & Post-Graduation achievers",
              "Special recognition for competitive & professional exams",
              "Content & registration details will be updated soon"
            ],
            bulletsGu: [
              "SSC, HSC, ગ્રેજ્યુએશન અને પોસ્ટ-ગ્રેજ્યુએશન તેજસ્વી વિદ્યાર્થીઓ",
              "સ્પર્ધાત્મક અને વ્યાવસાયિક પરીક્ષાઓ માટે વિશેષ સન્માન",
              "વિગતો અને નોંધણી માહિતી ટૂંક સમયમાં અપડેટ થશે"
            ]
          },
          {
            icon: "📚",
            titleEn: "Scholarships & Educational Aid",
            titleGu: "શિષ્યવૃત્તિ અને શૈક્ષણિક સહાય",
            descEn:
              "Financial support, notebook distribution, and scholarship guidance for deserving students.",
            descGu:
              "જરૂરિયાતમંદ અને તેજસ્વી વિદ્યાર્થીઓ માટે આર્થિક સહાય, નોટબુક વિતરણ અને શિષ્યવૃત્તિ માર્ગદર્શન.",
            bulletsEn: [
              "Higher education & tuition assistance",
              "Government scholarship awareness & form support",
              "Donor sponsorship opportunities"
            ],
            bulletsGu: [
              "ઉચ્ચ શિક્ષણ અને ફી સહાય",
              "સરકારી શિષ્યવૃત્તિ માર્ગદર્શન અને ફોર્મ સહાય",
              "દાતાશ્રીઓ માટે શૈક્ષણિક સહયોગની તક"
            ]
          }
        ]
      },
      {
        id: "guidance",
        labelEn: "Career & Guidance",
        labelGu: "કારકિર્દી માર્ગદર્શન",
        cards: [
          {
            icon: "🧭",
            titleEn: "Career Counseling & Workshops",
            titleGu: "કારકિર્દી માર્ગદર્શન અને સેમિનાર",
            descEn:
              "Mentorship sessions, competitive exam coaching updates, and skill-development resources.",
            descGu:
              "નિષ્ણાતો દ્વારા કારકિર્દી માર્ગદર્શન, સ્પર્ધાત્મક પરીક્ષાની તૈયારી અને કૌશલ્ય વિકાસ.",
            bulletsEn: [
              "Stream selection after 10th & 12th",
              "UPSC, MPSC, GPSC, Banking & Railway guidance",
              "Upcoming workshop schedules will appear here"
            ],
            bulletsGu: [
              "ધોરણ ૧૦ અને ૧૨ પછી અભ્યાસક્રમની પસંદગી",
              "UPSC, MPSC, GPSC, બેંકિંગ અને રેલવે પરીક્ષા માર્ગદર્શન",
              "આગામી સેમિનારની માહિતી અહીં મૂકવામાં આવશે"
            ]
          }
        ]
      }
    ]
  },

  "samuh-lagan": {
    portalId: "samuh-lagan",
    permissionId: "samuh_lagan",
    icon: "💒",
    titleEn: "Samuh Lagan",
    titleGu: "સમૂહ લગ્ન",
    subtitleEn:
      "Community mass wedding initiative promoting unity, simplicity, and collective celebration.",
    subtitleGu:
      "સમાજમાં એકતા, સાદગી અને સહકારને પ્રોત્સાહન આપતો સામૂહિક લગ્નોત્સવ.",
    sections: [
      {
        id: "overview",
        labelEn: "Samuh Lagan Overview",
        labelGu: "સમૂહ લગ્ન પરિચય",
        cards: [
          {
            icon: "💍",
            titleEn: "Upcoming Samuh Lagan Mahotsav",
            titleGu: "આગામી સમૂહ લગ્ન મહોત્સવ",
            descEn:
              "Details of upcoming community Samuh Lagan dates, venue, couple registration, and ceremony schedule.",
            descGu:
              "આગામી સમૂહ લગ્નની તારીખ, સ્થળ, યુગલ નોંધણી અને કાર્યક્રમની સંપૂર્ણ વિગતો.",
            bulletsEn: [
              "Event date, venue & ceremony timeline (to be updated)",
              "Bride & groom registration guidelines",
              "Gift kit (Kariyavar) & hospitality details"
            ],
            bulletsGu: [
              "કાર્યક્રમની તારીખ, સ્થળ અને સમયપત્રક (ટૂંક સમયમાં)",
              "વર-વધૂ નોંધણી માટેની માર્ગદર્શિકા",
              "કરિયાવર અને મહેમાન વ્યવસ્થાની વિગતો"
            ]
          },
          {
            icon: "🤝",
            titleEn: "Donors, Sponsors & Volunteers",
            titleGu: "દાતાશ્રીઓ અને સ્વયંસેવકો",
            descEn:
              "Honoring generous community donors and inviting volunteers to support Samuh Lagan arrangements.",
            descGu:
              "સમૂહ લગ્નમાં સહયોગ આપનાર દાતાશ્રીઓનું સન્માન અને સ્વયંસેવક નોંધણી.",
            bulletsEn: [
              "Kanyadaan & Kariyavar sponsorship details",
              "Food & Mandap donor recognition",
              "Volunteer committee coordination"
            ],
            bulletsGu: [
              "કન્યાદાન અને કરિયાવર સહયોગની વિગતો",
              "ભોજન અને મંડપ દાતાશ્રીઓની યાદી",
              "સ્વયંસેવક સમિતિ સંકલન"
            ]
          }
        ]
      },
      {
        id: "rules",
        labelEn: "Rules & Documents",
        labelGu: "નિયમો અને દસ્તાવેજો",
        cards: [
          {
            icon: "📋",
            titleEn: "Eligibility & Required Documents",
            titleGu: "પાત્રતા અને જરૂરી દસ્તાવેજો",
            descEn:
              "Standard checklist of age proof, identity documents, and registration terms for participating families.",
            descGu:
              "ભાગ લેનાર પરિવારો માટે ઉંમરના પુરાવા, ઓળખપત્ર અને નોંધણીના નિયમોની યાદી.",
            bulletsEn: [
              "Age & identity proof for bride and groom",
              "Parent/guardian consent & family details",
              "Official rules will be published here soon"
            ],
            bulletsGu: [
              "વર અને વધૂના ઉંમર તથા ઓળખના પુરાવા",
              "માતા-પિતાની સંમતિ અને પરિવારની વિગતો",
              "સત્તાવાર નિયમો અહીં ટૂંક સમયમાં પ્રકાશિત થશે"
            ]
          }
        ]
      }
    ]
  },

  babasaheb: {
    portalId: "babasaheb",
    permissionId: "babasaheb",
    icon: "⚖️",
    titleEn: "Dr. Babasaheb Ambedkar",
    titleGu: "ડૉ. બાબાસાહેબ આંબેડકર",
    subtitleEn:
      "Tribute to Bharat Ratna Dr. B. R. Ambedkar — Architect of the Indian Constitution, champion of education, equality, and social justice.",
    subtitleGu:
      "ભારત રત્ન ડૉ. બી. આર. આંબેડકર — ભારતીય બંધારણના ઘડવૈયા, શિક્ષણ, સમાનતા અને સામાજિક ન્યાયના પ્રણેતાને વંદન.",
    sections: [
      {
        id: "legacy",
        labelEn: "Life & Legacy",
        labelGu: "જીવન અને કાર્ય",
        cards: [
          {
            icon: "📖",
            titleEn: "Biography & Milestones",
            titleGu: "જીવન ચરિત્ર અને મહત્વના પ્રસંગો",
            descEn:
              "Inspiring journey of Dr. Babasaheb Ambedkar from Mhow to Columbia, London School of Economics, and drafting the Constitution of India.",
            descGu:
              "મહૂથી કોલંબિયા, લંડન સ્કૂલ ઓફ ઇકોનોમિક્સ અને ભારતીય બંધારણના નિર્માણ સુધીની પ્રેરણાદાયી જીવનયાત્રા.",
            bulletsEn: [
              "Educate, Agitate, Organize — core message for society",
              "Key historical milestones & writings",
              "Detailed articles & timeline coming soon"
            ],
            bulletsGu: [
              "શિક્ષિત બનો, સંગઠિત બનો, સંઘર્ષ કરો — સમાજ માટેનો સંદેશ",
              "ઐતિહાસિક પ્રસંગો અને સાહિત્ય",
              "વિગતવાર લેખો અને સમયરેખા ટૂંક સમયમાં"
            ]
          },
          {
            icon: "🏛️",
            titleEn: "Constitution & Thoughts",
            titleGu: "બંધારણ અને વિચારો",
            descEn:
              "Selected quotes, constitutional values (Liberty, Equality, Fraternity), and educational resources for youth.",
            descGu:
              "પ્રેરણાદાયી સુવિચારો, બંધારણીય મૂલ્યો (સ્વતંત્રતા, સમાનતા, બંધુતા) અને યુવાનો માટે વાંચન.",
            bulletsEn: [
              "Preamble & Fundamental Rights highlights",
              "Selected speeches & books archive",
              "Community reading & quiz initiatives"
            ],
            bulletsGu: [
              "આમુખ અને મૂળભૂત અધિકારોની સમજ",
              "પસંદગીના પ્રવચનો અને પુસ્તકોનો સંગ્રહ",
              "યુવાનો માટે વાંચન અને જ્ઞાન પ્રવૃત્તિઓ"
            ]
          }
        ]
      },
      {
        id: "events",
        labelEn: "Jayanti & Programs",
        labelGu: "જયંતિ અને કાર્યક્રમો",
        cards: [
          {
            icon: "🕯️",
            titleEn: "Ambedkar Jayanti & Mahaparinirvan Din",
            titleGu: "આંબેડકર જયંતિ અને મહાપરિનિર્વાણ દિન",
            descEn:
              "Community tributes, Chaityabhoomi seva initiatives, blood donation camps, and commemorative programs.",
            descGu:
              "૧૪ એપ્રિલ જયંતિ મહોત્સવ, ૬ ડિસેમ્બર ચૈત્યભૂમિ સેવા પ્રકલ્પો અને સામાજિક કાર્યક્રમો.",
            bulletsEn: [
              "14 April — Dr. Babasaheb Ambedkar Jayanti celebrations",
              "6 December — Chaityabhoomi tribute & community seva",
              "Program details & photos will be updated here"
            ],
            bulletsGu: [
              "૧૪ એપ્રિલ — ડૉ. બાબાસાહેબ આંબેડકર જયંતિ ઉજવણી",
              "૬ ડિસેમ્બર — ચૈત્યભૂમિ વંદન અને સેવા પ્રકલ્પ",
              "કાર્યક્રમની વિગતો અને ફોટો ગેલેરી અહીં ઉપલબ્ધ રહેશે"
            ]
          }
        ]
      }
    ]
  },

  "about-meghwal": {
    portalId: "about-meghwal",
    permissionId: "about_meghwal",
    icon: "🏛️",
    titleEn: "About Meghwal",
    titleGu: "મેઘવાળ સમાજ પરિચય",
    subtitleEn:
      "History, heritage, saints, traditions, and proud journey of the Meghwal community and Mumbai Meghwal Panchayat.",
    subtitleGu:
      "મેઘવાળ સમાજનો ગૌરવશાળી ઇતિહાસ, સંત પરંપરા, સંસ્કૃતિ અને મુંબઈ મેઘવાળ પંચાયતની વિકાસયાત્રા.",
    sections: [
      {
        id: "heritage",
        labelEn: "History & Heritage",
        labelGu: "ઇતિહાસ અને વારસો",
        cards: [
          {
            icon: "🕉️",
            titleEn: "Sant Veer Meghmaya & Spiritual Heritage",
            titleGu: "સંત વીર મેઘમાયા અને સંત પરંપરા",
            descEn:
              "Remembering the supreme sacrifice of Sant Veer Meghmaya and the spiritual traditions that unite our community.",
            descGu:
              "સંત વીર મેઘમાયાના મહાન બલિદાન અને સમાજને એક તાંતણે બાંધતી આધ્યાત્મિક પરંપરાની ઝાંખી.",
            bulletsEn: [
              "Legacy of Sant Veer Meghmaya",
              "Community roots across Gujarat, Kutch, Saurashtra & Mumbai",
              "Detailed history content will be updated soon"
            ],
            bulletsGu: [
              "સંત વીર મેઘમાયાનો ગૌરવશાળી વારસો",
              "ગુજરાત, કચ્છ, સૌરાષ્ટ્ર અને મુંબઈમાં સમાજની ઓળખ",
              "વિગતવાર ઐતિહાસિક માહિતી ટૂંક સમયમાં અપડેટ થશે"
            ]
          },
          {
            icon: "🌟",
            titleEn: "Culture, Literature & Contributions",
            titleGu: "સંસ્કૃતિ, સાહિત્ય અને યોગદાન",
            descEn:
              "Celebrating our community's contributions in craftsmanship, social reform, education, and public service.",
            descGu:
              "કલા, સાહિત્ય, સામાજિક સુધારણા, શિક્ષણ અને જાહેર સેવામાં સમાજના યોગદાનની ગાથા.",
            bulletsEn: [
              "Traditional arts, heritage & community values",
              "Notable pioneers & social reformers",
              "Community milestones & achievements"
            ],
            bulletsGu: [
              "પરંપરાગત કલા, સંસ્કૃતિ અને સામાજિક મૂલ્યો",
              "સમાજના અગ્રણીઓ અને સમાજ સુધારકો",
              "સમાજની સિદ્ધિઓ અને મહત્વના પડાવો"
            ]
          }
        ]
      },
      {
        id: "panchayat",
        labelEn: "Mumbai Meghwal Panchayat",
        labelGu: "મુંબઈ મેઘવાળ પંચાયત",
        cards: [
          {
            icon: "🤝",
            titleEn: "Our Mission & Social Initiatives",
            titleGu: "અમારું ધ્યેય અને સામાજિક પ્રવૃત્તિઓ",
            descEn:
              "How Mumbai Meghwal Panchayat (CWC) serves families across Mumbai through education, health, matrimony, and unity.",
            descGu:
              "મુંબઈ મેઘવાળ પંચાયત (CWC) દ્વારા શિક્ષણ, આરોગ્ય, લગ્ન પરિચય અને સામાજિક એકતાની સેવાઓ.",
            bulletsEn: [
              "Central Working Committee & Vibhag network",
              "Community welfare & digital portal services",
              "More details & historical archives coming soon"
            ],
            bulletsGu: [
              "સેન્ટ્રલ વર્કિંગ કમિટી અને વિભાગ નેટવર્ક",
              "સામાજિક કલ્યાણ અને ડિજિટલ પોર્ટલ સેવાઓ",
              "વધુ વિગતો અને ઐતિહાસિક દસ્તાવેજો ટૂંક સમયમાં"
            ]
          }
        ]
      }
    ]
  }
};
