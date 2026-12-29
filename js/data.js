// PawCare AI — knowledge base (edit freely)
const SYMPTOMS = [
 {id:'not_eating', label:'🍽️ Not eating', pts:2, causes:'Stomach upset, fever, tooth pain, stress or infection'},
 {id:'vomiting', label:'🤮 Vomiting', pts:3, causes:'Food intolerance, infection, poison/debris, stomach issue'},
 {id:'diarrhea', label:'💩 Diarrhea / loose motion', pts:3, causes:'Food change, infection, parasites'},
 {id:'cough', label:'😮‍💨 Coughing / sneezing', pts:2, causes:'Throat irritation, kennel cough, allergy, chest infection'},
 {id:'breathing', label:'🫁 Fast / difficult breathing', pts:6, red:true, causes:'Can indicate serious chest/heart problem — needs urgent vet attention'},
 {id:'lethargy', label:'😴 Very sleepy / weak', pts:3, causes:'Fever, pain, dehydration or infection'},
 {id:'fever_feel', label:'🌡️ Hot ears/nose — feels like fever', pts:3, causes:'Possible fever/infection (normal dog temp 101–102.5°F)'},
 {id:'not_drinking', label:'💧 Not drinking water', pts:3, causes:'Dehydration risk, mouth pain, nausea'},
 {id:'eye', label:'👁️ Eye discharge / red eyes', pts:2, causes:'Infection, allergy, injury'},
 {id:'hairfall', label:'🧶 Hair fall / bald patches', pts:1, causes:'Allergy, mites, diet issue, stress'},
 {id:'itching', label:'🦟 Excessive itching / scratching', pts:1, causes:'Fleas, allergy, skin infection'},
 {id:'limping', label:'🦿 Limping / leg pain', pts:3, causes:'Injury, sprain, joint pain'},
 {id:'urine', label:'🚽 Not urinating / straining', pts:5, red:true, causes:'Urinary blockage/infection — can become emergency quickly'},
 {id:'seizure', label:'⚡ Seizure / fits / collapse', pts:8, red:true, causes:'Neurological emergency — visit vet/ER immediately'},
 {id:'blood', label:'🩸 Blood in vomit/stool/urine', pts:5, red:true, causes:'Bleeding/infection/injury — needs prompt vet care'},
 {id:'swelling', label:'🎈 Swelling / wound / injury', pts:3, causes:'Infection, bite or injury'},
 {id:'drooling', label:'🤤 Excess drooling', pts:2, causes:'Nausea, mouth/tooth problem, poisoning (urgent if foam)'},
 {id:'behavior', label:'🙀 Behaviour change / hiding', pts:2, causes:'Pain, stress, fever — pets hide when unwell'},
];
// Ideal healthy weight (kg) for common breeds/sizes — guidance only, vet knows best
const BREED_IDEAL = {
 'Labrador':28,'Golden Retriever':29,'German Shepherd':30,'Beagle':11,'Pug':7,'Bulldog':23,'Rottweiler':50,'Doberman':35,'Boxer':28,'Cocker Spaniel':13,
 'Pomeranian':2.5,'Shih Tzu':5,'Dachshund':9,'Husky':23,'Indie Dog':18,'German Spitz':8,
 'Persian Cat':4,'Siamese':4.5,'Maine Coon':6,'British Shorthair':5,'Bengal':5,'Indie Cat':4,'Tabby':4.5,
 'Small Dog':7,'Medium Dog':18,'Large Dog':32,'Extra Large Dog':50,
};
const WASH_FREQ = { // days between washes
 short:{days:30,label:'Short coat — every ~30 days',tip:'Monthly bath is enough for most short-coat dogs. Brush weekly to remove loose hair.'},
 long:{days:18,label:'Long / fluffy coat — every ~18 days',tip:'Brush every 2–3 days to stop tangles/matting. Bath every 2–3 weeks.'},
 double:{days:45,label:'Double coat — every ~6 weeks',tip:'Bathing too often damages the double coat. Brush weekly instead; bathe only when truly dirty.'},
 skin:{days:12,label:'Sensitive skin — every ~12 days (gentle/medicated only if vet advised)',tip:'Use lukewarm water + gentle pet shampoo. If redness/itching continues, see a vet — medicated baths need advice.'},
 cat:{days:60,label:'Cats — usually no routine bathing needed',tip:'Cats groom themselves. Bathe only if very dirty or vet advises. Never force a bath — stress risk.'},
 bird:{days:14,label:'Birds — mist/spray bath 2–3× weekly',tip:'Offer shallow lukewarm water or gentle misting. No shampoo/soaps on birds.'},
 rabbit:{days:999,label:'Rabbits — avoid full baths',tip:'Rabbits should not be bathed in water (stress/hypothermia risk). Spot-clean paws/bottom only, ask a rabbit vet.'},
};
