(function (global) {
  "use strict";

  const STORAGE_KEY = "humonexus_gh_pages_state_v1";
  const SESSION_KEY = "humonexus_gh_pages_session_v1";
  const DATA_VERSION_KEY = "humonexus_data_version";
  const HUMONEXUS_DATA_VERSION = "v3";

  const KERALA_DISTRICTS = [
    "Thiruvananthapuram", "Kollam", "Pathanamthitta", "Alappuzha", "Kottayam",
    "Idukki", "Ernakulam", "Thrissur", "Palakkad", "Malappuram",
    "Kozhikode", "Wayanad", "Kannur", "Kasaragod"
  ];
  const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-"];
  const BLOOD_COMPATIBILITY_MAP = {
    "O-": ["O-"],
    "O+": ["O+", "O-"],
    "A-": ["A-", "O-"],
    "A+": ["A+", "A-", "O+", "O-"],
    "B-": ["B-", "O-"],
    "B+": ["B+", "B-", "O+", "O-"],
    "AB-": ["AB-", "A-", "B-", "O-"],
    "AB+": ["AB+", "AB-", "A+", "A-", "B+", "B-", "O+", "O-"]
  };
  const SOS_PUBLIC_URGENCIES = [
    "Critical — Within 1 Hour",
    "Urgent — Within 3 Hours",
    "Scheduled Surgery"
  ];
  const DONOR_COOLDOWN_DAYS = 90;

  const KERALA_DISTRICT_COORDS = {
    "Thiruvananthapuram": [8.5241, 76.9366],
    "Kollam": [8.8932, 76.6141],
    "Pathanamthitta": [9.2648, 76.7870],
    "Alappuzha": [9.4981, 76.3388],
    "Kottayam": [9.5916, 76.5222],
    "Idukki": [9.8494, 76.9700],
    "Ernakulam": [9.9816, 76.2999],
    "Thrissur": [10.5276, 76.2144],
    "Palakkad": [10.7867, 76.6548],
    "Malappuram": [11.0510, 76.0711],
    "Kozhikode": [11.2588, 75.7804],
    "Wayanad": [11.6854, 76.1320],
    "Kannur": [11.8745, 75.3704],
    "Kasaragod": [12.4996, 74.9869]
  };

  function deterministicOffset(district, seedText) {
    const base = KERALA_DISTRICT_COORDS[district] || [10.8505, 76.2711];
    const str = String(seedText || district);
    let h = 0;
    for (let i = 0; i < str.length; i++) {
      h += str.charCodeAt(i) * (i + 1);
    }
    const latOff = ((h % 100) - 50) * 0.0012;
    const lonOff = ((Math.floor(h / 100) % 100) - 50) * 0.0012;
    return [Number((base[0] + latOff).toFixed(5)), Number((base[1] + lonOff).toFixed(5))];
  }

  function calculateDistanceKm(lat1, lon1, lat2, lon2) {
    if (lat1 == null || lon1 == null || lat2 == null || lon2 == null) return null;
    const toRad = (deg) => (Number(deg) * Math.PI) / 180;
    const rKm = 6371.0;
    const phi1 = toRad(lat1);
    const phi2 = toRad(lat2);
    const dPhi = toRad(Number(lat2) - Number(lat1));
    const dLam = toRad(Number(lon2) - Number(lon1));
    let a = Math.sin(dPhi / 2) ** 2 + Math.cos(phi1) * Math.cos(phi2) * (Math.sin(dLam / 2) ** 2);
    a = Math.min(1.0, Math.max(0.0, a));
    const c = 2.0 * Math.atan2(Math.sqrt(a), Math.sqrt(1.0 - a));
    return Number((rKm * c).toFixed(1));
  }

  function estimateTravelMinutes(distanceKm) {
    if (distanceKm == null) return null;
    return Math.max(5, Math.round((Number(distanceKm) / 38.0) * 60.0));
  }

  function isoDaysAgo(days) {
    const d = new Date(Date.now() - days * 86400000);
    return d.toISOString().slice(0, 10);
  }

  function buildSeedState() {
    const now = Date.now();
    const rawHospitals = [
      ["Govt. Medical College Thiruvananthapuram", "Thiruvananthapuram", "Ulloor - Akkulam Rd, Chalakkuzhi, Thiruvananthapuram, Kerala 695011", "+91-471-2528300", 24, 8, 28, 72, 19, "Available", true, {"A+": 26, "A-": 7, "B+": 22, "B-": 5, "O+": 30, "O-": 6, "AB+": 12, "AB-": 4}],
      ["KIMSHealth Thiruvananthapuram", "Thiruvananthapuram", "P.B. No. 1, Anayara P.O., Thiruvananthapuram, Kerala 695029", "+91-471-2941400", 16, 6, 20, 54, 14, "Available", true, {"A+": 18, "A-": 5, "B+": 16, "B-": 4, "O+": 22, "O-": 4, "AB+": 9, "AB-": 3}],
      ["Govt. Medical College Kollam (Parippally)", "Kollam", "Parippally, Kollam, Kerala 691574", "+91-474-2575050", 12, 4, 14, 36, 9, "On Call", false, {"A+": 13, "A-": 3, "B+": 12, "B-": 2, "O+": 16, "O-": 2, "AB+": 6, "AB-": 2}],
      ["NS Memorial Institute of Medical Sciences Kollam", "Kollam", "Palathara, Thattamala P.O., Kollam, Kerala 691020", "+91-474-2723199", 11, 4, 13, 34, 8, "Available", true, {"A+": 14, "A-": 4, "B+": 11, "B-": 3, "O+": 15, "O-": 3, "AB+": 5, "AB-": 2}],
      ["General Hospital Pathanamthitta", "Pathanamthitta", "College Rd, Pathanamthitta, Kerala 689645", "+91-468-2222464", 7, 2, 9, 24, 5, "On Call", false, {"A+": 9, "A-": 2, "B+": 8, "B-": 2, "O+": 12, "O-": 2, "AB+": 4, "AB-": 1}],
      ["Believers Church Medical College Thiruvalla", "Pathanamthitta", "St. Thomas Nagar, Kuttapuzha, Thiruvalla, Pathanamthitta, Kerala 689103", "+91-469-2703100", 15, 5, 18, 46, 12, "Available", true, {"A+": 15, "A-": 4, "B+": 13, "B-": 3, "O+": 18, "O-": 4, "AB+": 7, "AB-": 2}],
      ["Govt. T.D. Medical College Alappuzha", "Alappuzha", "Vandanam, Alappuzha, Kerala 688005", "+91-477-2282015", 17, 6, 21, 49, 13, "Available", true, {"A+": 17, "A-": 4, "B+": 15, "B-": 3, "O+": 20, "O-": 4, "AB+": 8, "AB-": 2}],
      ["District Hospital Mavelikkara", "Alappuzha", "Mavelikkara, Alappuzha, Kerala 690101", "+91-479-2302255", 6, 2, 7, 20, 4, "On Call", false, {"A+": 8, "A-": 2, "B+": 7, "B-": 1, "O+": 10, "O-": 2, "AB+": 3, "AB-": 1}],
      ["Govt. Medical College Kottayam (MCH Kottayam)", "Kottayam", "Gandhi Nagar, Arpookara, Kottayam, Kerala 686008", "+91-481-2597284", 20, 7, 24, 58, 16, "Available", true, {"A+": 21, "A-": 6, "B+": 18, "B-": 4, "O+": 24, "O-": 5, "AB+": 10, "AB-": 3}],
      ["Caritas Hospital Kottayam", "Kottayam", "Thellakom P.O., Kottayam, Kerala 686630", "+91-481-2790025", 14, 5, 16, 41, 11, "Available", true, {"A+": 15, "A-": 4, "B+": 13, "B-": 3, "O+": 17, "O-": 3, "AB+": 7, "AB-": 2}],
      ["Govt. Medical College Idukki (Painavu)", "Idukki", "Cheruthoni - Painavu Rd, Idukki, Kerala 685602", "+91-4862-233075", 8, 3, 10, 26, 6, "Available", false, {"A+": 10, "A-": 2, "B+": 9, "B-": 2, "O+": 13, "O-": 2, "AB+": 4, "AB-": 1}],
      ["St. John's Hospital Kattappana", "Idukki", "Kattappana, Idukki, Kerala 685508", "+91-4868-272230", 7, 2, 8, 22, 5, "On Call", false, {"A+": 9, "A-": 2, "B+": 8, "B-": 1, "O+": 11, "O-": 2, "AB+": 4, "AB-": 1}],
      ["Amrita Institute Kochi", "Ernakulam", "Ponekkara, AIMS P.O., Kochi, Ernakulam, Kerala 682041", "+91-484-2851234", 22, 9, 26, 64, 18, "Available", true, {"A+": 24, "A-": 7, "B+": 21, "B-": 5, "O+": 28, "O-": 6, "AB+": 11, "AB-": 4}],
      ["Govt. Medical College Ernakulam (Kalamassery)", "Ernakulam", "HMT Colony P.O., Kalamassery, Ernakulam, Kerala 683503", "+91-484-2411460", 16, 5, 19, 45, 12, "Available", true, {"A+": 17, "A-": 4, "B+": 15, "B-": 3, "O+": 21, "O-": 4, "AB+": 8, "AB-": 2}],
      ["Aster Medcity Kochi", "Ernakulam", "Kuttisahib Rd, Cheranelloor, South Chittoor, Kochi, Kerala 682027", "+91-484-6699999", 19, 7, 22, 56, 15, "Available", true, {"A+": 19, "A-": 5, "B+": 17, "B-": 4, "O+": 23, "O-": 5, "AB+": 9, "AB-": 3}],
      ["Govt. Medical College Thrissur (MCH Thrissur)", "Thrissur", "Mulagunnathukavu, Thrissur, Kerala 680596", "+91-487-2200310", 18, 6, 22, 52, 14, "Available", true, {"A+": 20, "A-": 5, "B+": 17, "B-": 4, "O+": 23, "O-": 4, "AB+": 9, "AB-": 3}],
      ["Jubilee Mission Medical College Thrissur", "Thrissur", "Bishop Alapatt Rd, East Fort, Thrissur, Kerala 680005", "+91-487-2432200", 14, 5, 17, 43, 11, "On Call", true, {"A+": 15, "A-": 4, "B+": 14, "B-": 3, "O+": 18, "O-": 3, "AB+": 7, "AB-": 2}],
      ["District Hospital Palakkad", "Palakkad", "Robinson Rd, Santhi Nagar, Palakkad, Kerala 678001", "+91-491-2533327", 10, 3, 12, 31, 7, "Available", false, {"A+": 12, "A-": 3, "B+": 11, "B-": 2, "O+": 15, "O-": 3, "AB+": 5, "AB-": 2}],
      ["PK Das Institute of Medical Sciences Ottapalam", "Palakkad", "Vaniamkulam, Ottapalam, Palakkad, Kerala 679522", "+91-466-2344500", 11, 4, 13, 33, 8, "On Call", false, {"A+": 13, "A-": 3, "B+": 10, "B-": 2, "O+": 14, "O-": 2, "AB+": 5, "AB-": 1}],
      ["Govt. Medical College Manjeri", "Malappuram", "Medical College Rd, Manjeri, Malappuram, Kerala 676121", "+91-483-2764056", 12, 4, 14, 36, 8, "In Surgery", false, {"A+": 13, "A-": 3, "B+": 11, "B-": 2, "O+": 16, "O-": 2, "AB+": 5, "AB-": 2}],
      ["KIMS Alshifa Perinthalmanna", "Malappuram", "Ooty Road, Perinthalmanna, Malappuram, Kerala 679322", "+91-4933-227616", 11, 4, 13, 34, 9, "Available", true, {"A+": 14, "A-": 4, "B+": 12, "B-": 3, "O+": 17, "O-": 3, "AB+": 6, "AB-": 2}],
      ["Govt. Medical College Kozhikode (MCH Kozhikode)", "Kozhikode", "Medical College P.O., Kozhikode, Kerala 673008", "+91-495-2350216", 25, 8, 30, 74, 20, "Available", true, {"A+": 25, "A-": 7, "B+": 22, "B-": 5, "O+": 29, "O-": 6, "AB+": 11, "AB-": 4}],
      ["Aster MIMS Kozhikode", "Kozhikode", "Mini Bypass Rd, Govindapuram, Kozhikode, Kerala 673016", "+91-495-2488000", 14, 5, 18, 42, 11, "Available", true, {"A+": 16, "A-": 4, "B+": 14, "B-": 3, "O+": 19, "O-": 2, "AB+": 8, "AB-": 1}],
      ["Baby Memorial Hospital Kozhikode", "Kozhikode", "Indira Gandhi Rd, Arayidathupalam, Kozhikode, Kerala 673004", "+91-495-2723272", 12, 6, 15, 38, 10, "On Call", true, {"A+": 14, "A-": 5, "B+": 12, "B-": 4, "O+": 17, "O-": 3, "AB+": 7, "AB-": 2}],
      ["Govt. Medical College Wayanad (Mananthavady)", "Wayanad", "Mananthavady, Wayanad, Kerala 670645", "+91-4935-240264", 9, 3, 11, 27, 6, "Available", false, {"A+": 11, "A-": 2, "B+": 10, "B-": 2, "O+": 14, "O-": 2, "AB+": 4, "AB-": 1}],
      ["DM WIMS Medical College Meppadi", "Wayanad", "Naseera Nagar, Meppadi, Wayanad, Kerala 673577", "+91-4936-287000", 10, 4, 12, 30, 7, "On Call", false, {"A+": 12, "A-": 3, "B+": 10, "B-": 2, "O+": 13, "O-": 2, "AB+": 5, "AB-": 1}],
      ["Govt. Medical College Kannur (MCH Pariyaram)", "Kannur", "Pariyaram, Kannur, Kerala 670503", "+91-497-2808111", 19, 6, 22, 54, 14, "Available", true, {"A+": 18, "A-": 5, "B+": 16, "B-": 4, "O+": 22, "O-": 4, "AB+": 8, "AB-": 3}],
      ["Aster MIMS Kannur", "Kannur", "Chala East, NH 66, Kannur, Kerala 670621", "+91-497-2736000", 12, 4, 14, 36, 9, "Available", true, {"A+": 14, "A-": 4, "B+": 12, "B-": 3, "O+": 16, "O-": 3, "AB+": 6, "AB-": 2}],
      ["General Hospital Kasaragod", "Kasaragod", "Taluk Rd, Kasaragod, Kerala 671121", "+91-4994-230080", 7, 2, 8, 22, 5, "On Call", false, {"A+": 9, "A-": 2, "B+": 8, "B-": 2, "O+": 12, "O-": 2, "AB+": 4, "AB-": 1}],
      ["KIMS Sunrise Hospital Kanhangad", "Kasaragod", "Kanhangad, Kasaragod, Kerala 671315", "+91-467-2204000", 8, 3, 9, 25, 6, "Available", false, {"A+": 10, "A-": 2, "B+": 9, "B-": 2, "O+": 13, "O-": 2, "AB+": 4, "AB-": 1}]
    ];

    const hospitals = rawHospitals.map((h, idx) => {
      const [lat, lon] = deterministicOffset(h[1], h[0]);
      return {
        id: idx + 1,
        name: h[0],
        district: h[1],
        address: h[2],
        contact_number: h[3],
        icu_beds_available: h[4],
        ot_rooms_ready: h[5],
        ventilators_available: h[6],
        nurses_on_duty: h[7],
        surgeons_on_duty: h[8],
        surgeon_status: h[9],
        is_organ_transplant_licensed: h[10],
        blood_inventory: h[11],
        latitude: lat,
        longitude: lon
      };
    });

    const staffUsers = [
      { id: 1, name: "Shaham", email: "shaham007@gmail.com", phone: "+91-9447000101", password: "shan123", role: "admin", blood_group: "A+", district: "Malappuram", hospital_id: null, last_donation_date: null, availability_window: "24/7 Emergency", is_available_now: true },
      { id: 2, name: "DR Isha", email: "isha007@gmail.com", phone: "+91-9447000202", password: "isha123", role: "doctor", blood_group: "O-", district: "Malappuram", hospital_id: 23, last_donation_date: null, availability_window: "24/7 Emergency", is_available_now: true },
      { id: 3, name: "Naja Jasmin", email: "najajinu@gmail.com", phone: "+91-9447000303", password: "naja123", role: "nurse", blood_group: "O-", district: "Areckode", hospital_id: 23, last_donation_date: null, availability_window: "24/7 Emergency", is_available_now: true }
    ];

    const rawDonors = [
      ["Viva Rapid-Response Donor", "donor.kerala@humonexus.in", "+91 98470 11223", "O+", "Malappuram", null, "24/7 Viva Rapid Response", true, "user123"],
      ["Muhammed Fidhan", "fidhan.kvm@gmail.com", "+91-7356623259", "A+", "Malappuram", null, "24/7 Emergency", true, "fidhan@123"],
      ["Muhammed Nashid (Biker Lead)", "nashid.biker@gmail.com", "+91-9847000404", "O-", "Malappuram", 135, "24/7 Emergency", true, "user123", 21],
      ["Muhammed Jaseel", "jaseel.biker@gmail.com", "+91-9895112201", "B+", "Kozhikode", 180, "6 PM - 9 AM", true, "user123"],
      ["Hadi", "hadi@gmail.com", "+91-9072242069", "AB+", "Thrissur", 102, "Weekends & Nights", true, "hadi@123"],
      ["Sreya Suresh (Cooldown)", "sreya.suresh@gmail.com", "+91-8089892558", "O+", "Thiruvananthapuram", 18, "6 PM - 9 AM", false, "sreya@123"],
      ["Salman Faris (Cooldown)", "salman.f@humonexus.in", "+91-9633556605", "A-", "Malappuram", 54, "Weekends & Nights", false, "user123"],
      ["jamfeen", "jamfeen.mlp@humonexus.in", "+91-9447110001", "O-", "Malappuram", 145, "24/7 Emergency", true, "jamfi123"],
      ["Meera Krishnan", "meera.tvm@humonexus.in", "+91-9447110002", "A-", "Thiruvananthapuram", 120, "24/7 Emergency", true, "user123"],
      ["Nikhil Varghese", "nikhil.klm@humonexus.in", "+91-9447110003", "B-", "Kollam", 160, "24/7 Emergency", true, "user123"],
      ["Athira Chandran", "athira.klm@humonexus.in", "+91-9447110004", "O+", "Kollam", 32, "Weekends & Nights", false, "user123"],
      ["Jithin Thomas", "jithin.pta@humonexus.in", "+91-9447110005", "AB-", "Pathanamthitta", 115, "24/7 Emergency", true, "user123"],
      ["Sneha Mathews", "sneha.pta@humonexus.in", "+91-9447110006", "A+", "Pathanamthitta", 98, "6 PM - 9 AM", true, "user123"],
      ["Harikrishnan S", "hari.alp@humonexus.in", "+91-9447110007", "B+", "Alappuzha", 130, "24/7 Emergency", true, "user123"],
      ["Anjali Das", "anjali.alp@humonexus.in", "+91-9447110008", "O-", "Alappuzha", 200, "24/7 Emergency", true, "user123"],
      ["Basil George", "basil.ktm@humonexus.in", "+91-9447110009", "AB+", "Kottayam", 150, "24/7 Emergency", true, "user123"],
      ["Divya Kurian", "divya.ktm@humonexus.in", "+91-9447110010", "A-", "Kottayam", 41, "6 PM - 9 AM", false, "user123"],
      ["Roshan Sebastian", "roshan.idk@humonexus.in", "+91-9447110011", "O+", "Idukki", 110, "24/7 Emergency", true, "user123"],
      ["Neha Antony", "neha.idk@humonexus.in", "+91-9447110012", "B-", "Idukki", 190, "Weekends & Nights", true, "user123"],
      ["Fawas Ibrahim", "fawas.ekm@humonexus.in", "+91-9447110013", "O-", "Ernakulam", 140, "24/7 Emergency", true, "user123"],
      ["Lakshmi Priya", "lakshmi.ekm@humonexus.in", "+91-9447110014", "AB-", "Ernakulam", 175, "24/7 Emergency", true, "user123"],
      ["Sooraj Pillai", "sooraj.ekm@humonexus.in", "+91-9447110015", "B+", "Ernakulam", 12, "6 PM - 9 AM", false, "user123"],
      ["Midhun Mohan", "midhun.tsr@humonexus.in", "+91-9447110016", "A-", "Thrissur", 125, "24/7 Emergency", true, "user123"],
      ["Gopika Warrier", "gopika.tsr@humonexus.in", "+91-9447110017", "O+", "Thrissur", 210, "24/7 Emergency", true, "user123"],
      ["Karthik Subramanian", "karthik.pkd@humonexus.in", "+91-9447110018", "B-", "Palakkad", 132, "24/7 Emergency", true, "user123"],
      ["Reshma Unnikrishnan", "reshma.pkd@humonexus.in", "+91-9447110019", "A+", "Palakkad", 64, "Weekends & Nights", false, "user123"],
      ["Shibil Rahman", "shibil.mlp@humonexus.in", "+91-9447110020", "AB-", "Malappuram", 148, "24/7 Emergency", true, "user123"],
      ["Safa NK", "safa.mlp@humonexus.in", "+91-9447110021", "A+", "Malappuram", 105, "6 PM - 9 AM", true, "safa123"],
      ["Niyas Aboobacker", "niyas.kkd@humonexus.in", "+91-9447110022", "O-", "Kozhikode", 165, "24/7 Emergency", true, "user123"],
      ["Devika Raj", "devika.kkd@humonexus.in", "+91-9447110023", "AB+", "Kozhikode", 27, "Weekends & Nights", false, "user123"],
      ["Amal Jose", "amal.wyd@humonexus.in", "+91-9447110024", "A+", "Wayanad", 122, "24/7 Emergency", true, "user123"],
      ["Fathima Zoya", "zoya.wyd@humonexus.in", "+91-9447110025", "O+", "Wayanad", 155, "24/7 Emergency", true, "user123"],
      ["VishnuPrasad K", "vishnu.knr@humonexus.in", "+91-9447110026", "B-", "Kannur", 118, "24/7 Emergency", true, "user123"],
      ["Rifaath Nazer", "rifaath.knr@humonexus.in", "+91-9447110027", "A-", "Kannur", 71, "6 PM - 9 AM", false, "user123"],
      ["Pranav Shetty", "pranav.ksd@humonexus.in", "+91-9447110028", "O-", "Kasaragod", 142, "24/7 Emergency", true, "user123"],
      ["Amina Beevi", "amina.ksd@humonexus.in", "+91-9447110029", "AB+", "Kasaragod", 195, "24/7 Emergency", true, "user123"],
      ["Rahul Ravindran", "rahul.tvm@humonexus.in", "+91-9447110030", "B+", "Thiruvananthapuram", 112, "24/7 Emergency", true, "user123"],
      ["Sana Sulfikar", "sana.ekm@humonexus.in", "+91-9447110031", "A+", "Ernakulam", 134, "24/7 Emergency", true, "user123"],
      ["Dileep Kumar", "dileep.pkd@humonexus.in", "+91-9447110032", "O+", "Palakkad", 167, "24/7 Emergency", true, "user123"]
    ];

    const donors = rawDonors.map((d, idx) => {
      const [lat, lon] = deterministicOffset(d[4], d[1]);
      return {
        id: 10 + idx,
        name: d[0],
        email: d[1],
        phone: d[2],
        password: d[8] || "user123",
        role: "patient",
        blood_group: d[3],
        district: d[4],
        hospital_id: d[9] ?? null,
        last_donation_date: d[5] != null ? isoDaysAgo(d[5]) : null,
        availability_window: d[6],
        is_available_now: d[7],
        latitude: lat,
        longitude: lon
      };
    });

    const users = [...staffUsers, ...donors].map((u) => {
      if (u.latitude == null || u.longitude == null) {
        const [lat, lon] = deterministicOffset(u.district, u.email);
        return { ...u, latitude: lat, longitude: lon };
      }
      return u;
    });

    const sosList = [
      {
        id: 1,
        tracking_code: "HNX-SOS-101",
        response_token: "hnx-tok-101",
        patient_name: "Shahana",
        blood_group: "O-",
        units_needed: 3,
        urgency: "Critical — Within 1 Hour",
        district: "Malappuram",
        hospital_name: "Govt. Medical College Manjeri",
        contact_phone: "+91-9847011223",
        biker_network_alerted: true,
        status: "Broadcasted",
        accepted_donor_name: null,
        accepted_eta_minutes: null,
        accepted_at: null,
        created_at: new Date(now - 12 * 60000).toISOString()
      },
      {
        id: 2,
        tracking_code: "HNX-SOS-102",
        response_token: "hnx-tok-102",
        patient_name: "Nidhin",
        blood_group: "AB-",
        units_needed: 2,
        urgency: "Urgent — Within 3 Hours",
        district: "Kozhikode",
        hospital_name: "Aster MIMS Kozhikode",
        contact_phone: "+91-9447122334",
        biker_network_alerted: true,
        status: "Verified & Dispatched",
        accepted_donor_name: null,
        accepted_eta_minutes: null,
        accepted_at: null,
        created_at: new Date(now - 34 * 60000).toISOString()
      },
      {
        id: 3,
        tracking_code: "HNX-SOS-103",
        response_token: "hnx-tok-103",
        patient_name: "Nandhana",
        blood_group: "B+",
        units_needed: 4,
        urgency: "Critical — Within 1 Hour",
        district: "Ernakulam",
        hospital_name: "Amrita Institute Kochi",
        contact_phone: "+91-9895033445",
        biker_network_alerted: true,
        status: "Donor En Route",
        accepted_donor_name: "Fawas Ibrahim",
        accepted_eta_minutes: 15,
        accepted_at: new Date(now - 2 * 60000).toISOString(),
        created_at: new Date(now - 8 * 60000).toISOString()
      }
    ];

    const organs = [
      { id: 1, donor_name: "vyshak", blood_group: "O+", organ_type: "Kidney", district: "Kozhikode", consent_verified: true, status: "Active Pledge" },
      { id: 2, donor_name: "Haniya", blood_group: "A+", organ_type: "Cornea", district: "Malappuram", consent_verified: true, status: "Active Pledge" },
      { id: 3, donor_name: "Akash", blood_group: "B+", organ_type: "Liver", district: "malappuram vengara", consent_verified: true, status: "Matched" },
      { id: 4, donor_name: "Abhinanth", blood_group: "O-", organ_type: "Heart", district: "Malappuram manjeri", consent_verified: true, status: "Active Pledge" }
    ];

    return {
      dataVersion: HUMONEXUS_DATA_VERSION,
      hospitals,
      users,
      sosList,
      organs,
      adminNotifications: [
        {
          id: 3,
          actor_name: "Fawas Ibrahim",
          actor_role: "patient",
          hospital_name: "Amrita Institute Kochi",
          action_summary: "Confirmed rapid response for HNX-SOS-103 at Amrita Institute Kochi (Donor En Route, ETA 15 mins)",
          category: "Blood SOS",
          is_read_by_admin: false,
          timestamp: new Date(now - 2 * 60000).toISOString()
        },
        {
          id: 2,
          actor_name: "DR Isha",
          actor_role: "doctor",
          hospital_name: "Aster MIMS Kozhikode",
          action_summary: "Approved & dispatched AB- match for HNX-SOS-102 (Nidhin) -> Verified & Dispatched",
          category: "Match Approved",
          is_read_by_admin: false,
          timestamp: new Date(now - 30 * 60000).toISOString()
        },
        {
          id: 1,
          actor_name: "Public (Shahana)",
          actor_role: "patient",
          hospital_name: "Govt. Medical College Manjeri",
          action_summary: "Submitted Emergency Blood SOS HNX-SOS-101: 3u O- for Shahana (Critical — Within 1 Hour) at Govt. Medical College Manjeri, Malappuram",
          category: "Blood SOS",
          is_read_by_admin: false,
          timestamp: new Date(now - 12 * 60000).toISOString()
        }
      ],
      auditLogs: [
        {
          id: 1,
          actor_email: "system@humonexus.in",
          actor_role: "system",
          action: "SYSTEM_AUTO_SEED",
          details: "Initialized HUMONEXUS Kerala 14-district network (GitHub Pages Static Mode).",
          created_at: new Date(now).toISOString()
        }
      ],
      dispatchLogs: []
    };
  }

  const REPLACED_SEED_EMAILS = new Set([
    "nashid.biker@humonexus.in",
    "jaseel.biker@humonexus.in",
    "vivek.n@humonexus.in",
    "sreya.suresh@humonexus.in",
    "arjun.tvm@humonexus.in",
    "safna.mlp@humonexus.in"
  ]);

  function migrateStateIfNeeded(parsed) {
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      const freshFallback = buildSeedState();
      saveState(freshFallback);
      return freshFallback;
    }

    let storedVersion = null;
    try {
      storedVersion = global.localStorage.getItem(DATA_VERSION_KEY);
    } catch (_) {}

    if (storedVersion === HUMONEXUS_DATA_VERSION && parsed.dataVersion === HUMONEXUS_DATA_VERSION) {
      if (!Array.isArray(parsed.adminNotifications)) parsed.adminNotifications = [];
      if (!Array.isArray(parsed.hospitals) || !parsed.hospitals.length) parsed.hospitals = buildSeedState().hospitals;
      if (!Array.isArray(parsed.users) || !parsed.users.length) parsed.users = buildSeedState().users;
      if (!Array.isArray(parsed.sosList)) parsed.sosList = buildSeedState().sosList;
      if (!Array.isArray(parsed.organs)) parsed.organs = buildSeedState().organs;
      if (!Array.isArray(parsed.auditLogs)) parsed.auditLogs = [];
      if (!Array.isArray(parsed.dispatchLogs)) parsed.dispatchLogs = [];
      return parsed;
    }

    const fresh = buildSeedState();
    const seedUserIds = new Set(fresh.users.map((u) => u.id));
    const seedUserEmails = new Set(fresh.users.map((u) => String(u.email || "").toLowerCase()));
    const seedHospitalIds = new Set(fresh.hospitals.map((h) => h.id));
    const seedOrganIds = new Set(fresh.organs.map((o) => o.id));

    const customUsers = Array.isArray(parsed.users)
      ? parsed.users.filter((u) => {
          if (!u || typeof u !== "object" || !u.email) return false;
          const email = String(u.email || "").toLowerCase();
          return !seedUserIds.has(u.id) && !seedUserEmails.has(email) && !REPLACED_SEED_EMAILS.has(email);
        })
      : [];

    const customHospitals = Array.isArray(parsed.hospitals)
      ? parsed.hospitals.filter((h) => h && typeof h === "object" && h.name && !seedHospitalIds.has(h.id))
      : [];

    const customOrgans = Array.isArray(parsed.organs)
      ? parsed.organs.filter((o) => o && typeof o === "object" && o.donor_name && !seedOrganIds.has(o.id))
      : [];

    const validSos = Array.isArray(parsed.sosList)
      ? parsed.sosList.filter((s) => s && typeof s === "object" && s.patient_name)
      : [];

    const migrated = {
      ...fresh,
      hospitals: [...fresh.hospitals, ...customHospitals],
      users: [...fresh.users, ...customUsers],
      sosList: validSos.length ? validSos : fresh.sosList,
      organs: [...fresh.organs, ...customOrgans],
      adminNotifications: Array.isArray(parsed.adminNotifications) && parsed.adminNotifications.length
        ? parsed.adminNotifications
        : fresh.adminNotifications,
      auditLogs: Array.isArray(parsed.auditLogs) && parsed.auditLogs.length ? parsed.auditLogs : fresh.auditLogs,
      dispatchLogs: Array.isArray(parsed.dispatchLogs) ? parsed.dispatchLogs : fresh.dispatchLogs
    };
    saveState(migrated);
    return migrated;
  }

  function loadState() {
    try {
      const raw = global.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return migrateStateIfNeeded(parsed);
      }
    } catch (_) {}
    const seeded = buildSeedState();
    saveState(seeded);
    return seeded;
  }

  function pushAdminNotification(state, actorName, actorRole, hospitalName, actionSummary, category) {
    if (!Array.isArray(state.adminNotifications)) state.adminNotifications = [];
    const nextId = state.adminNotifications.reduce((m, n) => Math.max(m, Number(n.id) || 0), 0) + 1;
    state.adminNotifications.unshift({
      id: nextId,
      actor_name: actorName || "System",
      actor_role: actorRole || "system",
      hospital_name: hospitalName || "Kerala Network",
      action_summary: actionSummary || "",
      category: category || "Staff Update",
      is_read_by_admin: false,
      timestamp: new Date().toISOString()
    });
    if (state.adminNotifications.length > 150) {
      state.adminNotifications = state.adminNotifications.slice(0, 150);
    }
  }

  function formatActorName(user) {
    if (!user) return "Public / Bystander";
    const clean = String(user.name || "").trim();
    if (user.role === "doctor" && !clean.toLowerCase().startsWith("dr")) return `Dr. ${clean}`;
    if (user.role === "nurse" && !clean.toLowerCase().startsWith("nurse")) return `Nurse ${clean}`;
    return clean || user.email;
  }

  function saveState(state) {
    try {
      state.dataVersion = HUMONEXUS_DATA_VERSION;
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      global.localStorage.setItem(DATA_VERSION_KEY, HUMONEXUS_DATA_VERSION);
    } catch (_) {}
  }

  function getSessionUserId() {
    try {
      const val = global.localStorage.getItem(SESSION_KEY);
      return val ? Number(val) : null;
    } catch (_) {
      return null;
    }
  }

  function setSessionUserId(uid) {
    try {
      if (uid == null) global.localStorage.removeItem(SESSION_KEY);
      else global.localStorage.setItem(SESSION_KEY, String(uid));
    } catch (_) {}
  }

  function getCurrentUser(state) {
    const uid = getSessionUserId();
    if (!uid) return null;
    return state.users.find((u) => u.id === uid) || null;
  }

  function donorCooldownInfo(u) {
    if (!u.last_donation_date) return [true, null, 0];
    const diffDays = Math.floor((Date.now() - new Date(u.last_donation_date).getTime()) / 86400000);
    if (diffDays >= DONOR_COOLDOWN_DAYS) return [true, diffDays, 0];
    return [false, diffDays, Math.max(0, DONOR_COOLDOWN_DAYS - diffDays)];
  }

  function enrichHospital(h) {
    const stock = {};
    let total = 0;
    BLOOD_GROUPS.forEach((g) => {
      const val = Number((h.blood_inventory && h.blood_inventory[g]) || 0);
      stock[g] = val;
      total += val;
    });
    return { ...h, blood_inventory: stock, total_blood_units: total };
  }

  function enrichUser(u, state) {
    const [isEligible, daysSince, daysRemaining] = donorCooldownInfo(u);
    const hosp = state.hospitals.find((h) => h.id === u.hospital_id);
    return {
      id: u.id,
      name: u.name,
      email: u.email,
      phone: u.phone,
      role: u.role,
      blood_group: u.blood_group,
      district: u.district,
      hospital_id: u.hospital_id,
      hospital_name: hosp ? hosp.name : null,
      last_donation_date: u.last_donation_date,
      is_eligible_donor: isEligible,
      days_since_last_donation: daysSince,
      cooldown_days_remaining: daysRemaining,
      availability_window: u.availability_window || "24/7 Emergency",
      is_available_now: Boolean(u.is_available_now),
      latitude: u.latitude,
      longitude: u.longitude
    };
  }

  function urgencyWindowMinutes(urgency) {
    if (String(urgency || "").startsWith("Critical")) return 60;
    if (String(urgency || "").startsWith("Urgent")) return 180;
    return 1440;
  }

  function enrichSos(s) {
    const createdMs = new Date(s.created_at || Date.now()).getTime() || Date.now();
    const urgency = String(s.urgency || "Urgent — Within 3 Hours");
    const mins = urgencyWindowMinutes(urgency);
    const deadline = new Date(createdMs + mins * 60000).toISOString();
    return {
      ...s,
      patient_name: s.patient_name || "Emergency Patient",
      blood_group: s.blood_group || "O+",
      units_needed: Number(s.units_needed || 1),
      urgency,
      status: s.status || "Broadcasted",
      hospital_name: s.hospital_name || "Kerala Network Hospital",
      district: s.district || "Malappuram",
      contact_phone: s.contact_phone || "",
      tracking_code: s.tracking_code || `HNX-SOS-${100 + (Number(s.id) || 0)}`,
      golden_hour_deadline: deadline,
      urgency_window_minutes: mins
    };
  }

  function resolveRefCoords(state, district, hospitalName, userLat, userLon) {
    if (userLat != null && userLon != null && String(userLat).trim() !== "" && String(userLon).trim() !== "") {
      const lat = Number(userLat);
      const lon = Number(userLon);
      if (!Number.isNaN(lat) && !Number.isNaN(lon)) return [lat, lon, "Live GPS"];
    }
    if (hospitalName) {
      const q = hospitalName.toLowerCase();
      const hosp = state.hospitals.find((h) => h.name.toLowerCase().includes(q));
      if (hosp && hosp.latitude != null && hosp.longitude != null) {
        return [hosp.latitude, hosp.longitude, hosp.name];
      }
    }
    const base = KERALA_DISTRICT_COORDS[district] || [10.8505, 76.2711];
    return [base[0], base[1], district || "Kerala"];
  }

  function rankNearest(state, bloodGroup, refLat, refLon) {
    const compatible = BLOOD_COMPATIBILITY_MAP[bloodGroup] || [bloodGroup];
    const donors = state.users
      .filter((u) => u.role === "patient" && u.is_available_now && compatible.includes(u.blood_group))
      .filter((u) => donorCooldownInfo(u)[0])
      .map((u) => {
        const distKm = calculateDistanceKm(refLat, refLon, u.latitude, u.longitude);
        const etaMin = estimateTravelMinutes(distKm);
        const isExact = u.blood_group === bloodGroup;
        const info = enrichUser(u, state);
        info.match_type = isExact ? "Exact Match" : "Universal Compatible";
        info.distance_km = distKm;
        info.eta_minutes = etaMin;
        return { isExact, distKm: distKm != null ? distKm : 9999, info };
      })
      .sort((a, b) => (a.isExact === b.isExact ? a.distKm - b.distKm : a.isExact ? -1 : 1) || a.info.name.localeCompare(b.info.name))
      .map((x) => x.info);

    const hospitals = state.hospitals
      .map((h) => {
        const units = Number((h.blood_inventory && h.blood_inventory[bloodGroup]) || 0);
        if (units <= 0) return null;
        const distKm = calculateDistanceKm(refLat, refLon, h.latitude, h.longitude);
        const etaMin = estimateTravelMinutes(distKm);
        const hd = enrichHospital(h);
        hd.requested_blood_group = bloodGroup;
        hd.units_available_for_group = units;
        hd.distance_km = distKm;
        hd.eta_minutes = etaMin;
        return hd;
      })
      .filter(Boolean)
      .sort((a, b) => (a.distance_km ?? 9999) - (b.distance_km ?? 9999) || b.units_available_for_group - a.units_available_for_group);

    return { compatible, donors, hospitals };
  }

  function makeRespondUrl(token) {
    return `respond.html?token=${encodeURIComponent(token)}`;
  }

  function makeErr(msg) {
    const err = new Error(msg);
    err.status = 400;
    return err;
  }

  function handle(url, options = {}) {
    const method = String(options.method || "GET").toUpperCase();
    const baseOrigin = (global.location && global.location.origin && global.location.origin !== "null")
      ? global.location.origin
      : "http://localhost";
    const parsed = new URL(url, baseOrigin);
    const path = parsed.pathname;
    const body = options.body ? JSON.parse(options.body) : {};
    const state = loadState();
    const user = getCurrentUser(state);

    // Normalize relative path if hosted under /humonexus/
    const apiIdx = path.indexOf("/api/");
    const apiPath = apiIdx >= 0 ? path.slice(apiIdx) : path;

    if (apiPath === "/api/me" && method === "GET") {
      if (!user) throw makeErr("Authentication required");
      return { authenticated: true, user: enrichUser(user, state) };
    }

    if (apiPath === "/api/login" && method === "POST") {
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      const found = state.users.find((u) => u.email.toLowerCase() === email && u.password === password);
      if (!found) throw makeErr("Invalid email or password");
      setSessionUserId(found.id);
      state.auditLogs.unshift({
        id: Date.now(),
        actor_email: found.email,
        actor_role: found.role,
        action: "USER_LOGIN",
        details: `Session started for ${found.email} (${found.role})`,
        created_at: new Date().toISOString()
      });
      saveState(state);
      return { message: "Login successful", user: enrichUser(found, state) };
    }

    if (apiPath === "/api/logout" && method === "POST") {
      setSessionUserId(null);
      return { message: "Logged out successfully" };
    }

    if (apiPath === "/api/dashboard-data" && method === "GET") {
      const distFilter = (parsed.searchParams.get("district") || "").trim();
      const bgFilter = (parsed.searchParams.get("blood_group") || "").trim().toUpperCase();

      const allHospitals = state.hospitals.map(enrichHospital);
      const hospitals = distFilter && KERALA_DISTRICTS.includes(distFilter)
        ? allHospitals.filter((h) => h.district === distFilter)
        : allHospitals;

      const bloodStockByGroup = {};
      BLOOD_GROUPS.forEach((g) => (bloodStockByGroup[g] = 0));
      const bloodStockByDistrict = {};
      KERALA_DISTRICTS.forEach((d) => {
        bloodStockByDistrict[d] = { total_units: 0 };
        BLOOD_GROUPS.forEach((g) => (bloodStockByDistrict[d][g] = 0));
      });

      allHospitals.forEach((h) => {
        BLOOD_GROUPS.forEach((g) => {
          const u = h.blood_inventory[g] || 0;
          bloodStockByGroup[g] += u;
          if (bloodStockByDistrict[h.district]) {
            bloodStockByDistrict[h.district][g] += u;
            bloodStockByDistrict[h.district].total_units += u;
          }
        });
      });

      const urgencyRank = {
        "Critical — Within 1 Hour": 0,
        "Urgent — Within 3 Hours": 1,
        "Scheduled Surgery": 2
      };
      let sosRows = state.sosList.map(enrichSos);
      if (distFilter && KERALA_DISTRICTS.includes(distFilter)) sosRows = sosRows.filter((s) => s.district === distFilter);
      if (bgFilter && BLOOD_GROUPS.includes(bgFilter)) sosRows = sosRows.filter((s) => s.blood_group === bgFilter);
      sosRows.sort((a, b) => {
        const fa = a.status === "Fulfilled" ? 1 : 0;
        const fb = b.status === "Fulfilled" ? 1 : 0;
        if (fa !== fb) return fa - fb;
        return (urgencyRank[a.urgency] ?? 9) - (urgencyRank[b.urgency] ?? 9);
      });
      const activeSos = sosRows.filter((s) => s.status !== "Fulfilled");

      let donorRows = state.users.filter((u) => u.role === "patient" && u.blood_group);
      if (distFilter && KERALA_DISTRICTS.includes(distFilter)) donorRows = donorRows.filter((u) => u.district === distFilter);
      if (bgFilter && BLOOD_GROUPS.includes(bgFilter)) donorRows = donorRows.filter((u) => u.blood_group === bgFilter);
      const enrichedDonors = donorRows.map((u) => enrichUser(u, state)).sort((a, b) => a.name.localeCompare(b.name));
      const eligibleDonors = enrichedDonors.filter((d) => d.is_eligible_donor);
      const cooldownDonors = enrichedDonors.filter((d) => !d.is_eligible_donor);

      const transplantCenters = allHospitals.filter((h) => h.is_organ_transplant_licensed);
      let organRows = [...state.organs];
      if (distFilter && KERALA_DISTRICTS.includes(distFilter)) organRows = organRows.filter((o) => o.district === distFilter);
      if (bgFilter && BLOOD_GROUPS.includes(bgFilter)) organRows = organRows.filter((o) => o.blood_group === bgFilter);
      const isStaff = user && (user.role === "admin" || user.role === "doctor");
      const organRegistry = organRows.slice().reverse().map((o) =>
        isStaff
          ? { ...o }
          : {
              id: o.id,
              pledge_ref: `HNX-ORG-${100 + o.id}`,
              blood_group: o.blood_group,
              organ_type: o.organ_type,
              district: o.district,
              consent_verified: o.consent_verified,
              status: o.status,
              routed_to: "Verified Kerala K-SOTTO Transplant Hospital"
            }
      );

      return {
        kerala_districts: KERALA_DISTRICTS,
        blood_groups: BLOOD_GROUPS,
        blood_compatibility_map: BLOOD_COMPATIBILITY_MAP,
        sos_urgencies: SOS_PUBLIC_URGENCIES,
        cooldown_policy_days: DONOR_COOLDOWN_DAYS,
        blood_stock_by_group: bloodStockByGroup,
        blood_stock_by_district: bloodStockByDistrict,
        hospitals,
        active_sos: activeSos,
        all_sos: sosRows,
        eligible_donors: eligibleDonors,
        cooldown_donors: cooldownDonors,
        donor_stats: {
          total_registered_donors: enrichedDonors.length,
          eligible_count: eligibleDonors.length,
          in_cooldown_count: cooldownDonors.length
        },
        organ_transplant_centers: transplantCenters,
        organ_registry: organRegistry,
        summary: {
          total_blood_units: Object.values(bloodStockByGroup).reduce((s, v) => s + v, 0),
          total_hospitals: allHospitals.length,
          total_icu_beds: allHospitals.reduce((s, h) => s + h.icu_beds_available, 0),
          total_ot_rooms_ready: allHospitals.reduce((s, h) => s + h.ot_rooms_ready, 0),
          total_ventilators: allHospitals.reduce((s, h) => s + h.ventilators_available, 0),
          active_sos_count: activeSos.length,
          eligible_donors_count: eligibleDonors.length,
          transplant_centers_count: transplantCenters.length,
          active_organ_pledges_count: organRegistry.filter((o) => o.status === "Active Pledge").length
        }
      };
    }

    if (apiPath === "/api/sos/nearest" && method === "POST") {
      const bg = String(body.blood_group || "").trim().toUpperCase();
      if (!BLOOD_GROUPS.includes(bg)) throw makeErr("Invalid blood_group");
      const dist = String(body.district || "").trim();
      const hosp = String(body.hospital_name || "").trim();
      const [refLat, refLon, refSource] = resolveRefCoords(state, dist, hosp, body.user_latitude, body.user_longitude);
      const { compatible, donors, hospitals } = rankNearest(state, bg, refLat, refLon);
      return {
        reference: { latitude: refLat, longitude: refLon, source: refSource },
        compatible_blood_groups: compatible,
        nearest_donors: donors.slice(0, 12),
        nearest_hospitals: hospitals.slice(0, 10)
      };
    }

    if (apiPath === "/api/sos" && method === "POST") {
      const patientName = String(body.patient_name || "").trim();
      const bg = String(body.blood_group || "").trim().toUpperCase();
      const urgency = String(body.urgency || "Critical — Within 1 Hour").trim();
      const dist = String(body.district || "").trim();
      const hosp = String(body.hospital_name || "").trim();
      const phone = String(body.contact_phone || "").trim();
      const units = Math.max(1, parseInt(body.units_needed || 1, 10) || 1);
      if (!patientName || !hosp || !phone) throw makeErr("patient_name, hospital_name, and contact_phone are required");
      if (!BLOOD_GROUPS.includes(bg)) throw makeErr("Invalid blood_group");
      if (!KERALA_DISTRICTS.includes(dist)) throw makeErr("Invalid district");

      const [refLat, refLon, refSource] = resolveRefCoords(state, dist, hosp, body.user_latitude, body.user_longitude);
      const nextId = state.sosList.reduce((m, s) => Math.max(m, s.id), 0) + 1;
      const token = `hnx-tok-${nextId}-${Math.random().toString(36).slice(2, 8)}`;
      const newSos = {
        id: nextId,
        tracking_code: `HNX-SOS-${100 + nextId}`,
        response_token: token,
        patient_name: patientName,
        blood_group: bg,
        units_needed: units,
        urgency,
        district: dist,
        hospital_name: hosp,
        contact_phone: phone,
        biker_network_alerted: Boolean(body.biker_network_alerted ?? true),
        status: "Broadcasted",
        accepted_donor_name: null,
        accepted_eta_minutes: null,
        accepted_at: null,
        user_latitude: refLat,
        user_longitude: refLon,
        user_location_label: String(body.user_location_label || dist),
        created_at: new Date().toISOString()
      };
      state.sosList.unshift(newSos);

      const { compatible, donors, hospitals } = rankNearest(state, bg, refLat, refLon);
      const dispatchLogs = [];
      donors.forEach((d, idx) => {
        const st = idx < 10 ? "Dispatched (Alert Ready)" : "Standby Tier";
        dispatchLogs.push(
          { id: Date.now() + idx * 2, sos_id: newSos.id, tracking_code: newSos.tracking_code, donor_name: d.name, channel: "Email", recipient: d.email, status: st, timestamp: new Date().toISOString() },
          { id: Date.now() + idx * 2 + 1, sos_id: newSos.id, tracking_code: newSos.tracking_code, donor_name: d.name, channel: "SMS", recipient: d.phone, status: st, timestamp: new Date().toISOString() }
        );
      });
      state.dispatchLogs.unshift(...dispatchLogs);
      state.auditLogs.unshift({
        id: Date.now(),
        actor_email: user ? user.email : "emergency-public@humonexus.in",
        actor_role: user ? user.role : "public_patient",
        action: "SOS_BROADCAST",
        details: `${newSos.tracking_code} for ${patientName} (${units}u ${bg}) at ${hosp}, ${dist}`,
        created_at: new Date().toISOString()
      });
      pushAdminNotification(
        state,
        user ? formatActorName(user) : `Public (${patientName})`,
        user ? user.role : "patient",
        hosp,
        `Submitted Emergency Blood SOS ${newSos.tracking_code}: ${units}u ${bg} for ${patientName} (${urgency}) at ${hosp}, ${dist}`,
        "Blood SOS"
      );
      saveState(state);

      return {
        message: "Emergency Blood SOS broadcast created",
        sos: enrichSos(newSos),
        reference: { latitude: refLat, longitude: refLon, source: refSource },
        accept_url: makeRespondUrl(token),
        compatible_blood_groups: compatible,
        matching_eligible_donors_notified: donors.length,
        matched_donors: donors,
        nearest_hospitals: hospitals.slice(0, 8),
        dispatch_logs: dispatchLogs
      };
    }

    if (apiPath.startsWith("/api/sos/track/") && method === "GET") {
      const code = decodeURIComponent(apiPath.replace("/api/sos/track/", "")).trim().toUpperCase();
      const sos = state.sosList.find((s) => (s.tracking_code || `HNX-SOS-${100 + s.id}`).toUpperCase() === code);
      if (!sos) throw makeErr(`No SOS found for Tracking ID ${code}`);
      const enriched = enrichSos(sos);
      return {
        sos: enriched,
        stages: [
          { key: "Broadcasted", label: "Broadcasted", done: true },
          { key: "Doctor Verified", label: "Doctor Verified", done: ["Verified & Dispatched", "Donor En Route", "Fulfilled"].includes(sos.status) },
          { key: "Donor En Route", label: "Donor Accepted", done: ["Donor En Route", "Fulfilled"].includes(sos.status) || Boolean(sos.accepted_at) },
          { key: "Fulfilled", label: "Fulfilled", done: sos.status === "Fulfilled" }
        ]
      };
    }

    if (apiPath.startsWith("/api/sos/respond/") && method === "GET") {
      const token = decodeURIComponent(apiPath.replace("/api/sos/respond/", "")).trim();
      const sos = state.sosList.find((s) => s.response_token === token);
      if (!sos) throw makeErr("Invalid or expired SOS link");
      return { sos: enrichSos(sos) };
    }

    if (apiPath.startsWith("/api/sos/respond/") && method === "POST") {
      const token = decodeURIComponent(apiPath.replace("/api/sos/respond/", "")).trim();
      const sos = state.sosList.find((s) => s.response_token === token);
      if (!sos) throw makeErr("Invalid or expired SOS response token");
      const donorName = String(body.donor_name || "").trim() || "Verified Rapid-Response Donor";
      const eta = Math.max(1, parseInt(body.eta_minutes || 15, 10) || 15);
      sos.status = "Donor En Route";
      sos.accepted_donor_name = donorName;
      sos.accepted_eta_minutes = eta;
      sos.accepted_at = new Date().toISOString();
      const code = sos.tracking_code || `HNX-SOS-${100 + sos.id}`;
      pushAdminNotification(
        state,
        donorName,
        "patient",
        sos.hospital_name,
        `Confirmed rapid response for ${code} at ${sos.hospital_name} (Donor En Route, ETA ${eta} mins)`,
        "Blood SOS"
      );
      saveState(state);
      return {
        message: `Confirmed! ${donorName} is Donor En Route (ETA ${eta} mins) for ${sos.tracking_code}.`,
        sos: enrichSos(sos)
      };
    }

    if (apiPath === "/api/organ-pledge" && method === "POST") {
      const donorName = String(body.donor_name || "").trim();
      const bg = String(body.blood_group || "").trim().toUpperCase();
      const organType = String(body.organ_type || "").trim();
      const dist = String(body.district || "").trim();
      if (!donorName || !BLOOD_GROUPS.includes(bg) || !KERALA_DISTRICTS.includes(dist)) {
        throw makeErr("Valid donor_name, blood_group, organ_type, and district are required");
      }
      const nextId = state.organs.reduce((m, o) => Math.max(m, o.id), 0) + 1;
      const pledge = {
        id: nextId,
        donor_name: donorName,
        blood_group: bg,
        organ_type: organType,
        district: dist,
        consent_verified: Boolean(body.consent_verified ?? true),
        status: "Active Pledge"
      };
      state.organs.push(pledge);
      const matched = state.hospitals.filter((h) => h.is_organ_transplant_licensed && h.district === dist);
      const routed = (matched.length ? matched : state.hospitals.filter((h) => h.is_organ_transplant_licensed).slice(0, 3)).map((h) => ({
        id: h.id,
        name: h.name,
        district: h.district,
        contact_number: h.contact_number
      }));
      pushAdminNotification(
        state,
        donorName,
        "patient",
        routed.map((h) => h.name).join(", ") || dist,
        `Registered Organ Pledge HNX-ORG-${100 + pledge.id} (${organType}, ${bg}) in ${dist}`,
        "Organ Nodal"
      );
      saveState(state);
      return {
        message: "Organ donor pledge registered and routed exclusively to verified Kerala transplant hospitals & Doctor/Admin queue.",
        pledge: { ...pledge, pledge_ref: `HNX-ORG-${100 + pledge.id}` },
        routed_hospitals: routed
      };
    }

    if (apiPath === "/api/nurse/update-resources" && method === "POST") {
      if (!user || user.role !== "nurse") throw makeErr("Forbidden: nurse role required");
      const hosp = state.hospitals.find((h) => h.id === user.hospital_id);
      if (!hosp) throw makeErr("No hospital assigned");
      const capDiffs = [];
      const bloodDiffs = [];
      if (body.icu_beds_available != null) {
        const nextIcu = Math.max(0, Number(body.icu_beds_available));
        if (nextIcu !== hosp.icu_beds_available) capDiffs.push(`ICU beds from ${hosp.icu_beds_available} to ${nextIcu}`);
        hosp.icu_beds_available = nextIcu;
      }
      if (body.ventilators_available != null) {
        const nextVent = Math.max(0, Number(body.ventilators_available));
        if (nextVent !== hosp.ventilators_available) capDiffs.push(`ventilators from ${hosp.ventilators_available} to ${nextVent}`);
        hosp.ventilators_available = nextVent;
      }
      if (body.nurses_on_duty != null) {
        const nextNurses = Math.max(0, Number(body.nurses_on_duty));
        if (nextNurses !== hosp.nurses_on_duty) capDiffs.push(`nurses on duty from ${hosp.nurses_on_duty} to ${nextNurses}`);
        hosp.nurses_on_duty = nextNurses;
      }
      if (body.blood_inventory && typeof body.blood_inventory === "object") {
        Object.entries(body.blood_inventory).forEach(([g, val]) => {
          if (BLOOD_GROUPS.includes(g)) {
            const nextUnits = Math.max(0, Number(val));
            const prevUnits = Number(hosp.blood_inventory[g] || 0);
            if (nextUnits !== prevUnits) bloodDiffs.push(`${g}: ${prevUnits}u -> ${nextUnits}u`);
            hosp.blood_inventory[g] = nextUnits;
          }
        });
      }
      const actorDisplay = formatActorName(user);
      if (capDiffs.length) {
        pushAdminNotification(state, actorDisplay, "nurse", hosp.name, `Updated ${capDiffs.join(", ")} at ${hosp.name}`, "ICU Beds");
      }
      if (bloodDiffs.length) {
        pushAdminNotification(state, actorDisplay, "nurse", hosp.name, `Updated blood stock (${bloodDiffs.join(", ")}) at ${hosp.name}`, "Blood Stock");
      }
      if (!capDiffs.length && !bloodDiffs.length) {
        pushAdminNotification(state, actorDisplay, "nurse", hosp.name, `Verified ICU/Blood resource levels at ${hosp.name}`, "ICU Beds");
      }
      saveState(state);
      return { message: "Hospital blood & ICU resources updated", hospital: enrichHospital(hosp) };
    }

    if (apiPath === "/api/doctor/update-surgery" && method === "POST") {
      if (!user || user.role !== "doctor") throw makeErr("Forbidden: doctor role required");
      const hosp = state.hospitals.find((h) => h.id === user.hospital_id);
      if (!hosp) throw makeErr("No hospital assigned");
      const diffs = [];
      if (body.surgeon_status) {
        hosp.surgeon_status = body.surgeon_status;
        diffs.push(`surgeon_status=${body.surgeon_status}`);
      }
      if (body.ot_rooms_ready != null) {
        hosp.ot_rooms_ready = Math.max(0, Number(body.ot_rooms_ready));
        diffs.push(`ot_rooms_ready=${hosp.ot_rooms_ready}`);
      }
      if (body.surgeons_on_duty != null) {
        hosp.surgeons_on_duty = Math.max(0, Number(body.surgeons_on_duty));
        diffs.push(`surgeons_on_duty=${hosp.surgeons_on_duty}`);
      }
      pushAdminNotification(
        state,
        formatActorName(user),
        "doctor",
        hosp.name,
        `Updated OT/surgical readiness at ${hosp.name}: ${diffs.join(", ")}`,
        "OT Status"
      );
      saveState(state);
      return { message: "Surgical readiness updated", hospital: enrichHospital(hosp) };
    }

    if (apiPath === "/api/doctor/approve-transfer" && method === "POST") {
      if (!user || !["doctor", "admin"].includes(user.role)) throw makeErr("Forbidden");
      const res = { message: "Approval recorded" };
      const actorDisplay = formatActorName(user);
      if (body.organ_id != null) {
        const org = state.organs.find((o) => o.id === Number(body.organ_id));
        if (org) {
          org.status = body.status || "Matched";
          org.consent_verified = true;
          res.organ_record = org;
          pushAdminNotification(
            state,
            actorDisplay,
            user.role,
            org.district,
            `Approved Organ Pledge HNX-ORG-${100 + org.id} (${org.organ_type}, ${org.blood_group}) -> ${org.status}`,
            "Organ Nodal"
          );
        }
      }
      if (body.sos_id != null) {
        const sos = state.sosList.find((s) => s.id === Number(body.sos_id));
        if (sos) {
          sos.status = body.sos_status || "Verified & Dispatched";
          res.sos = enrichSos(sos);
          const code = sos.tracking_code || `HNX-SOS-${100 + sos.id}`;
          pushAdminNotification(
            state,
            actorDisplay,
            user.role,
            sos.hospital_name,
            `Approved & dispatched ${sos.blood_group} match for ${code} (${sos.patient_name}) -> ${sos.status}`,
            "Match Approved"
          );
        }
      }
      saveState(state);
      return res;
    }

    if (apiPath.startsWith("/api/admin/verify-sos/") && method === "POST") {
      if (!user || !["doctor", "admin"].includes(user.role)) throw makeErr("Forbidden");
      const sosId = Number(apiPath.split("/").pop());
      const sos = state.sosList.find((s) => s.id === sosId);
      if (!sos) throw makeErr("Emergency SOS request not found");
      sos.status = body.status || "Verified & Dispatched";
      const code = sos.tracking_code || `HNX-SOS-${100 + sos.id}`;
      const verb = sos.status === "Fulfilled" ? `Marked ${code} (${sos.patient_name}, ${sos.blood_group}) as Fulfilled` : `Approved & dispatched ${sos.blood_group} match for ${code} (${sos.patient_name})`;
      pushAdminNotification(state, formatActorName(user), user.role, sos.hospital_name, `${verb} at ${sos.hospital_name}`, "Match Approved");
      saveState(state);
      return { message: `SOS #${sos.id} updated`, sos: enrichSos(sos) };
    }

    if (apiPath === "/api/admin/add-hospital" && method === "POST") {
      if (!user || user.role !== "admin") throw makeErr("Forbidden");
      const nextId = state.hospitals.reduce((m, h) => Math.max(m, h.id), 0) + 1;
      const defUnits = Math.max(0, Number(body.default_blood_units || 0));
      const inv = {};
      BLOOD_GROUPS.forEach((g) => (inv[g] = defUnits));
      const [lat, lon] = deterministicOffset(body.district, body.name);
      const hosp = {
        id: nextId,
        name: body.name,
        district: body.district,
        address: body.address,
        contact_number: body.contact_number,
        icu_beds_available: Number(body.icu_beds_available || 0),
        ot_rooms_ready: Number(body.ot_rooms_ready || 0),
        ventilators_available: Number(body.ventilators_available || 0),
        nurses_on_duty: Number(body.nurses_on_duty || 0),
        surgeons_on_duty: Number(body.surgeons_on_duty || 0),
        surgeon_status: "Available",
        is_organ_transplant_licensed: Boolean(body.is_organ_transplant_licensed),
        blood_inventory: inv,
        latitude: lat,
        longitude: lon
      };
      state.hospitals.push(hosp);
      pushAdminNotification(
        state,
        formatActorName(user),
        "admin",
        hosp.name,
        `Added hospital ${hosp.name} (${hosp.district}) to Kerala emergency grid`,
        "Admin Config"
      );
      saveState(state);
      return { message: "Hospital added to Kerala network", hospital: enrichHospital(hosp) };
    }

    if (apiPath === "/api/admin/notifications" && method === "GET") {
      if (!user || user.role !== "admin") throw makeErr("Forbidden");
      const unread = state.adminNotifications.filter((n) => !n.is_read_by_admin).length;
      return { notifications: state.adminNotifications.slice(0, 100), unread_count: unread };
    }

    if (apiPath === "/api/admin/notifications/read" && method === "POST") {
      if (!user || user.role !== "admin") throw makeErr("Forbidden");
      state.adminNotifications.forEach((n) => (n.is_read_by_admin = true));
      saveState(state);
      return { message: "Marked as read", unread_count: 0 };
    }

    if (apiPath === "/api/admin/audit-logs" && method === "GET") {
      if (!user || user.role !== "admin") throw makeErr("Forbidden");
      const roleCounts = { admin: 0, doctor: 0, nurse: 0, patient: 0 };
      state.users.forEach((u) => {
        roleCounts[u.role] = (roleCounts[u.role] || 0) + 1;
      });
      return { role_counts: roleCounts, audit_logs: state.auditLogs.slice(0, 100) };
    }

    if (apiPath === "/api/theme" && method === "GET") {
      let saved = "dark";
      try {
        saved = global.localStorage.getItem("humonexus_global_theme") || "dark";
      } catch (_) {}
      return { theme: saved === "light" ? "light" : "dark" };
    }

    if (apiPath === "/api/admin/theme" && method === "POST") {
      if (!user || user.role !== "admin") throw makeErr("Forbidden");
      const nextTheme = String(body.theme || "").trim().toLowerCase() === "light" ? "light" : "dark";
      try {
        global.localStorage.setItem("humonexus_global_theme", nextTheme);
      } catch (_) {}
      state.auditLogs.unshift({
        id: Date.now(),
        actor_email: user.email,
        actor_role: "admin",
        action: "ADMIN_THEME_CHANGE",
        details: `Admin changed global platform theme to '${nextTheme}' mode`,
        created_at: new Date().toISOString()
      });
      pushAdminNotification(
        state,
        formatActorName(user),
        "admin",
        "Kerala Network",
        `Switched global platform theme to ${nextTheme === "light" ? "Light" : "Dark"} Mode`,
        "Admin Config"
      );
      saveState(state);
      return { message: `Global theme set to ${nextTheme}`, theme: nextTheme };
    }

    if (apiPath === "/api/admin/dispatch-logs" && method === "GET") {
      if (!user || user.role !== "admin") throw makeErr("Forbidden");
      return {
        dispatch_logs: state.dispatchLogs.slice(0, 150).map((l) => ({
          ...l,
          tracking_code: l.tracking_code || `HNX-SOS-${100 + (l.sos_id || 0)}`
        }))
      };
    }

    throw makeErr(`Unsupported endpoint in static mode: ${apiPath}`);
  }

  function isStaticHosting() {
    return (
      global.location.protocol === "file:" ||
      global.location.hostname.endsWith(".github.io")
    );
  }

  async function smartApiFetch(url, options = {}) {
    if (isStaticHosting()) {
      global.__HUMONEXUS_STATIC_MODE = true;
      return handle(url, options);
    }
    try {
      const res = await fetch(url, {
        headers: { "Content-Type": "application/json", ...(options.headers || {}) },
        ...options
      });
      const contentType = res.headers.get("content-type") || "";
      if ((res.status === 404 || res.status === 405) && !contentType.includes("application/json")) {
        global.__HUMONEXUS_STATIC_MODE = true;
        return handle(url, options);
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
      return data;
    } catch (err) {
      if (err && err.name === "TypeError") {
        global.__HUMONEXUS_STATIC_MODE = true;
        return handle(url, options);
      }
      throw err;
    }
  }

  function isIosDevice() {
    const ua = global.navigator.userAgent || "";
    return /iPad|iPhone|iPod/.test(ua) || (global.navigator.platform === "MacIntel" && global.navigator.maxTouchPoints > 1);
  }

  function buildSmsUrl(phone, message) {
    const clean = String(phone || "").replace(/[^\d+]/g, "");
    const sep = isIosDevice() ? "&" : "?";
    return `sms:${clean}${sep}body=${encodeURIComponent(message)}`;
  }

  function initWebNetworkStatus(toastFn) {
    if (!toastFn) return;
    global.addEventListener("offline", () => {
      toastFn("You are offline. Cached emergency views remain accessible.", "err");
    });
    global.addEventListener("online", () => {
      toastFn("Back online — live Kerala network sync restored.", "ok");
    });
  }

  const GLOBAL_THEME_KEY = "humonexus_global_theme";

  function getStoredGlobalTheme() {
    try {
      const val = global.localStorage.getItem(GLOBAL_THEME_KEY);
      return val === "light" ? "light" : "dark";
    } catch (_) {
      return "dark";
    }
  }

  function applyGlobalTheme(theme) {
    const mode = theme === "light" ? "light" : "dark";
    const isDark = mode === "dark";
    global.document.documentElement.classList.toggle("dark", isDark);
    global.document.documentElement.setAttribute("data-theme", mode);
    const meta = global.document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", isDark ? "#060d1a" : "#0B192C");
    return mode;
  }

  async function initGlobalTheme(onApply) {
    const initial = applyGlobalTheme(getStoredGlobalTheme());
    if (typeof onApply === "function") onApply(initial);
    try {
      const data = await smartApiFetch("/api/theme");
      if (data && (data.theme === "dark" || data.theme === "light")) {
        try {
          global.localStorage.setItem(GLOBAL_THEME_KEY, data.theme);
        } catch (_) {}
        const applied = applyGlobalTheme(data.theme);
        if (typeof onApply === "function") onApply(applied);
      }
    } catch (_) {}
  }

  async function setAdminGlobalTheme(nextTheme) {
    const target = nextTheme === "light" ? "light" : "dark";
    const data = await smartApiFetch("/api/admin/theme", {
      method: "POST",
      body: JSON.stringify({ theme: target })
    });
    const applied = data && data.theme ? data.theme : target;
    try {
      global.localStorage.setItem(GLOBAL_THEME_KEY, applied);
    } catch (_) {}
    applyGlobalTheme(applied);
    return applied;
  }

  global.HumonexusStaticApi = {
    handle,
    smartApiFetch,
    isStaticHosting,
    buildSmsUrl,
    initWebNetworkStatus,
    getStoredGlobalTheme,
    applyGlobalTheme,
    initGlobalTheme,
    setAdminGlobalTheme
  };
})(window);
