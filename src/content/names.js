// Common Albanian first names and surnames. Names are combined at random; no real person is looked up or copied.
const list = (s) => s.trim().split(/\s+/);

export const MALE = list(`Arben Luan Besnik Valon Alban Driton Blerim Ilir Erion Gent Fisnik Ardian Agron Avni Bashkim Bekim
Besim Burim Dardan Edon Endrit Ermal Enis Fatmir Fatos Flamur Florent Gazmend Genc Granit Isuf Jeton Kastriot Kreshnik Kushtrim
Labinot Leotrim Lirim Lulzim Mentor Mergim Milaim Naim Nderim Petrit Rinor Rrustem Sami Shpend Shpëtim Skënder Taulant Trim Urim
Veton Visar Xhevdet Ylli Zenel Arjan Artan Altin Dritan Elton Ervin Gëzim Klodian Ledian Olsi Redon Saimir Sokol Alket Bledar
Armend Egzon Liridon Muhamet Hamdi Nexhat Ramadan Sabri Selman Astrit`);

export const FEMALE = list(`Gentiana Arta Elira Blerta Vjollca Leonora Dafina Valbona Albina Fjolla Adelina Agnesa Alma Ana Anila
Ardita Arbnora Arjeta Besa Besarta Diellza Donika Drita Edona Elvana Emine Era Ermira Fatime Flaka Floriana Flutura Hana Hatixhe
Ilirjana Jehona Kaltrina Kimete Kumrije Lindita Lirije Luljeta Majlinda Merita Mimoza Mirjeta Nora Remzije Rina Rita Rozafa
Sanije Selvije Shkurte Shpresa Shqipe Teuta Tringa Valdete Valmira Venera Vesa Yllka Zana Zamira Entela Eralda Ina Klea Ornela
Rovena Suela Bukurie Xheneta Vlora Albulena Learta Rinesa`);

export const SURNAMES_KS = list(`Krasniqi Berisha Gashi Shala Hoxha Bytyqi Morina Kelmendi Shabani Rexhepi Hasani Hyseni Thaçi Kryeziu
Sadiku Osmani Ahmeti Mustafa Zeqiri Zogaj Haliti Ibrahimi Jashari Kastrati Kuqi Maloku Mehmeti Miftari Musliu Nimani Pllana Ramadani
Rrahmani Salihu Selimi Sylejmani Syla Tahiri Ukaj Veliu Vllasi Xhemajli Zenuni Ademi Aliu Avdiu Azemi Bajrami Beqiri Bislimi Bunjaku
Dervishi Emini Fazliu Ferizi Gjoni Halimi Hajdari Imeri Islami Jahiri Kamberi Kabashi Kurtaj Latifi Limani Lushaj Mazreku Mema
Murati Neziri Nuhiu Peci Qerimi Raci Rama Sahiti Sejdiu Shehu Spahiu Statovci Tasholli Uka Vata Zeka Zymberi Elezi Gjocaj Hoti`);

export const SURNAMES_AL = list(`Hoxha Shehu Prifti Dervishi Gjoka Leka Marku Kola Hysa Meta Çela Dhima Gjini Kodra Lleshi Muça Ndoja
Përmeti Qosja Rama Rexha Sula Toska Xhafa Zeneli Aliaj Bardhi Basha Beqiraj Bregu Cani Duka Frashëri Gega Gjata Hasa Ismaili Koçi
Kurti Laçi Lika Malaj Manaj Mema Mici Mucaj Murati Myftari Nika Osmani Pasha Peçi Pjetri Preçi Progri Rira Rroku Sinani Skënderi
Spahiu Stafa Tafaj Topalli Troka Turku Uku Veizaj Vrapi Xhaferi Zefi Zhupa Ymeri Balla Bejko Bushati Cara Dedja Doda Elezi Fino`);
