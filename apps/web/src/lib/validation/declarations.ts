/**
 * "Candidate declaration & consent forms" (Add employee, step 9), transcribed from resourcedata.in.
 * Shared by the form step and the generated PDF so both always say the same thing.
 * "Digigram" (the source's verification vendor) is replaced by "the Organization" / "संस्था".
 */
export type DeclarationItem = {
  key: string;
  /** Statement printed above the checkbox (English, then Marathi). */
  statement?: { en: string; mr: string };
  title: string;
  text: string;
};

export type DeclarationSection = {
  key: string;
  title: string;
  heading?: string;
  intro?: { en: string; mr: string };
  items: DeclarationItem[];
};

export const DECLARATIONS: DeclarationSection[] = [
  {
    key: "self",
    title: "1) Self Declaration",
    intro: {
      en: "All Information Submitted by Me for Verification, Including My Identity, Address, Education, Work Experience, Police Records, and Other Details, Is True and Correct to the Best of My Knowledge and I Assume Full Responsibility for Any Discrepancies That Arise When the Information Is Verified by the Organization.",
      mr: "रोजगार पडताळणीकरीता सादर केलेली माझी ओळख, पत्ता, शैक्षणिक पात्रता, कामाचा अनुभव, पोलीस नोंद व इतर माहिती माझ्या माहितीप्रमाणे खरी व बरोबर आहे आणि जेव्हा संस्थेद्वारे माहिती सत्यापित केली जाते तेव्हा उद्भवणाऱ्या या कोणत्याही विसंगतीसाठी मी संपूर्ण जबाबदारी स्वीकारतो.",
    },
    items: [
      {
        key: "personal",
        title: "Personal & Identity Information / वैयक्तिक व ओळख माहिती",
        text: "All Information Submitted by Me for Verification Is True and Correct to the Best of My Knowledge.",
      },
      {
        key: "criminal",
        statement: {
          en: "I Have Never Been Convicted in Any Criminal Case Nor Is Any Criminal Case Pending Against Me in Any Court.",
          mr: "माझ्यावर कोणत्याही गुन्ह्याची कारवाई झाली नाही व सध्या देखील माझ्यावर कोणताही गुन्हा न्यायालयात प्रलंबित नाही.",
        },
        title: "Criminal & Legal Record / गुन्हेगारी व कायदेशीर नोंद",
        text: "I Declare That I Have No Criminal Convictions or Pending Cases.",
      },
      {
        key: "verification",
        statement: {
          en: "I Hereby Authorize the Employer/Agency and Concerned Government Authorities to Verify My Documents and Background From Any Lawful Source Including the Police Department, Educational Institutions, and Previous Employers.",
          mr: "मी संस्थेस व संबंधित शासकीय प्राधिकरणास माझी कागदपत्रे व पार्श्वभूमी पोलीस, शैक्षणिक संस्था, पूर्वनियोजक आदींकडून कायदेशीररित्या पडताळण्यास परवानगी देतो/देते.",
        },
        title: "Permission for Verification / पडताळणीस परवानगी",
        text: "I Authorize the Employer to Verify My Documents and Background From Lawful Sources.",
      },
      {
        key: "responsibility",
        statement: {
          en: "If Any Information Given by Me Is Found to Be False or Misleading at Any Stage, My Candidature May Be Rejected Without Notice and Legal Action May Be Taken Against Me.",
          mr: "माझ्याकडून दिलेली माहिती चुकीची किंवा दिशाभूल करणारी आढळल्यास, माझी नोकरी नोटिसशिवाय संपुष्टात आणण्यात येईल व कायदेशीर कारवाई होऊ शकते.",
        },
        title: "Responsibility / जबाबदारी",
        text: "I Accept Full Responsibility for the Accuracy of Information Provided.",
      },
      {
        key: "final",
        statement: { en: "I Sign This Declaration Voluntarily and With Full Understanding.", mr: "ही घोषणा मी पूर्ण स्वेच्छेने व संपूर्ण समजुतीने केली आहे." },
        title: "Final Declaration / अंतिम घोषणा",
        text: "I Sign This Declaration Voluntarily and With Full Understanding.",
      },
    ],
  },
  {
    key: "background",
    title: "2) Background Verification / पडताळणी",
    heading: "BACKGROUND VERIFICATION DECLARATION पार्श्वभूमी पडताळणी घोषणा",
    intro: {
      en: "I Hereby Authorize the Organization and Its Designated Verification Agencies to Conduct Background Verification Based on the Information and Documents Submitted by Me. I Confirm That All Information Provided by Me Is True and Accurate to the Best of My Knowledge. I Consent to Verification of My Identity, Address, Education, Past Employment, Police Records, and Any Other Relevant Details From Lawful Sources.",
      mr: "मी संस्थेला व तिच्या अधिकृत पडताळणी संस्थांना माझ्याकडून सादर केलेल्या माहिती व कागदपत्रांच्या आधारे माझी पार्श्वभूमी तपासणी करण्यास संमती देतो/देते. माझ्याकडून दिलेली सर्व माहिती माझ्या माहितीनुसार खरी व बरोबर आहे, याची मी खात्री देतो/देते. ओळख, पत्ता, शैक्षणिक पात्रता, पूर्वानुभव, पोलिस नोंदी व इतर संबंधित तपशील अधिकृत स्रोतांद्वारे पडताळणी करण्यास मी मान्यता देतो/देते. दिलेली माहिती चुकीची अथवा दिशाभूल करणारी आढळल्यास संस्था माझी उमेदवारी रद्द करू शकते किंवा नोकरी समाप्त करू शकते, याची मला जाणीव आहे.",
    },
    items: [
      {
        key: "background",
        title: "I Accept Background Verification Terms",
        text: "I Understand That if Any Information Is Found to Be False or Misleading, the Organization Reserves the Right to Withdraw My Candidature or Terminate My Employment Without Notice.",
      },
    ],
  },
  {
    key: "medical",
    title: "3) Voluntary Medical Access Undertaking ऐच्छिक वैद्यकीय प्रवेश उपक्रम",
    intro: {
      en: "I Hereby Voluntarily Consent to Undergo a Medical Examination as Required by the Organization and Relevant Authorities for Employment. I Confirm That the Information Provided by Me Regarding My Health Is True to the Best of My Knowledge. I Authorize the Designated Medical Practitioner/Medical Facility to Conduct Necessary Tests to Determine My Fitness for Employment, and to Share the Fitness Status Report With the Organization. I Understand That the Medical Information Will Be Used Solely for Employment-Related Assessment and Will Be Kept Confidential.",
      mr: "मी संस्थेने व संबंधित शासकीय प्राधिकरणांनी रोजगाराकरिता आवश्यक ठरवलेल्या वैद्यकीय तपासणीस स्वेच्छेने संमती देतो/देते. माझ्या आरोग्याबाबत माझ्याकडून दिलेली माहिती माझ्या माहितीनुसार खरी आहे, याची मी खात्री देतो/देते. नियुक्त वैद्यकीय अधिकारी/वैद्यकीय संस्था यांना माझी वैद्यकीय तपासणी करण्यास तसेच माझ्या रोजगारासाठी आवश्यक वैद्यकीय सक्षमतेबाबतचा अहवाल संस्थेस देण्यास मी परवानगी देतो/देते. ही माहिती फक्त रोजगार संदर्भात वापरली जाईल व गोपनीय ठेवली जाईल, याची मला जाणीव आहे.",
    },
    items: [
      {
        key: "medical",
        title: "I Accept Medical Examination Terms",
        text: "I Agree That if at Any Stage I Am Found Medically Unfit as per Prescribed Standards, the Organization Reserves the Right to Withdraw My Candidature or Discontinue My Employment. ठरवलेल्या निकषांनुसार मी वैद्यकिय दृष्ट्या अपात्र आढळल्यास संस्था माझी उमेदवारी रद्द करू शकते किंवा नोकरी समाप्त करू शकते, यास मी संमती देतो/देते.",
      },
    ],
  },
  {
    key: "uan",
    title: "4) Declaration for Non-Availability of UAN & Consent to Create New UAN / यूएन / विद्यमान ईपीएफओ तयार नसेल तरच खाली दिलेली संमती सादर करा",
    intro: {
      en: "I Hereby Declare That I Have Never Been Registered Under the Employees Provident Fund Organisation (EPFO) and I Do Not Possess a UAN (Universal Account Number). I Confirm That: I Am Joining EPFO Coverage for the First Time. I Have Not Contributed to EPF Under Any Previous Employment. No UAN Has Ever Been Allotted to Me Earlier. I Hereby Authorize My Employer to Create a New UAN on My Behalf and Complete All Required Formalities Under EPFO, Including E-KYC Linking and Aadhaar Validation. I Understand That if It Is Later Found That a UAN Already Exists, I Will Immediately Inform the Employer and Cooperate for UAN Linking/Transfer as per EPFO Rules.",
      mr: "मी याद्वारे घोषित करतो/करते की, माझी पूर्वी कधीही EPFO (कर्मचारी भविष्य निर्वाह निधी संस्था) मध्ये नोंदणी झालेली नाही व माझ्याकडे UAN क्रमांक नाही. मी खालील गोष्टींची खात्री देतो/देते : मी प्रथमच ईपीएफओ योजनेत सामील होत आहे. पूर्वी कोणत्याही संस्थेमध्ये EPF योगदान केलेले नाही. माझ्या नावावर कोणतीही UAN जारी केलेला नाही. त्यामुळे नवीन UAN तयार करण्यासाठी व आवश्यक ई-kyc व आधार लिंकिंगसाठी मी माझ्या नियोक्त्यास संमती देतो/देते. भविष्यात UAN अस्तित्वात आढळल्यास मी त्वरित कळवीन व EPFO नियमानुसार UAN लिंक/ट्रान्सफर करण्यास सहकार्य करीन.",
    },
    items: [
      {
        key: "uan",
        title: "Consent for UAN Creation / यूएएन तयार करण्यास संमती",
        text: "Submit the Below Consent Only if UAN / Existing EPFO Is Not Created. (यूएन / विद्यमान ईपीएफओ तयार नसेल तरच खाली दिलेली संमती सादर करा)",
      },
    ],
  },
];

/** Every checkbox key, in order. */
export const DECLARATION_KEYS = DECLARATIONS.flatMap((s) => s.items.map((i) => i.key));

/**
 * Which declarations must be ticked for this candidate:
 * - "uan" only when no UAN was entered (it is the consent to create a new one);
 * - "criminal" not when the candidate reported a criminal case (it would be untrue).
 */
export function requiredDeclarations(opts: { hasUan: boolean; criminalCase?: string }): string[] {
  return DECLARATION_KEYS.filter((k) => !(k === "uan" && opts.hasUan) && !(k === "criminal" && opts.criminalCase === "Yes"));
}
