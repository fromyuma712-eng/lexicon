// 独自作成の聴解素材。ブラウザの英語音声で読み上げ、提出後にのみ台本を表示する。
const LISTENING_P=[
{id:'l01',title:'Office Supply Order',level:600,focus:'意図・言い換え',turns:[
{who:'A',text:'Did the replacement notebooks arrive? We need them for tomorrow’s workshop.'},
{who:'B',text:'The supplier sent the wrong size. I asked them to deliver the correct ones by this evening.'},
{who:'A',text:'Good. Please let me know as soon as they get here, so I can prepare the materials.'}],qs:[
{q:'What problem did the supplier cause?',ch:['It canceled the workshop.','It sent notebooks in the wrong size.','It delivered the order to another office.','It charged a higher price.'],a:1,skill:'詳細',ex:'sent the wrong size が根拠。'},
{q:'What does the first speaker want the second speaker to do?',ch:['Change the workshop date','Prepare a new purchase order','Notify the speaker when the notebooks arrive','Return all the workshop materials'],a:2,skill:'意図',ex:'let me know as soon as they get here は到着したら知らせてほしいという依頼。'},
{q:'When are the correct notebooks expected?',ch:['This evening','Tomorrow morning','Next week','After the workshop'],a:0,skill:'詳細',ex:'deliver the correct ones by this evening とある。'}]},
{id:'l02',title:'Training Announcement',level:600,focus:'要点・言い換え',turns:[
{who:'Announcement',text:'The safety training will begin at nine thirty instead of nine because the instructor’s train is delayed. Please wait in Conference Room C. The session will still finish at eleven, and the hands-on exercise will be slightly shorter. Anyone who cannot attend should email the training office before noon today.'}],qs:[
{q:'Why will the training start later?',ch:['The room is unavailable.','The instructor is delayed.','The exercise requires more time.','The office opens late.'],a:1,skill:'理由',ex:'because the instructor’s train is delayed が理由。'},
{q:'What part of the training will change?',ch:['The location','The ending time','The length of the practical exercise','The subject of the lesson'],a:2,skill:'言い換え',ex:'hands-on exercise will be slightly shorter は実習時間が短くなるという意味。'},
{q:'What should absent employees do?',ch:['Call the instructor tomorrow','Email the training office before noon','Go to another conference room','Watch a recording tonight'],a:1,skill:'詳細',ex:'email the training office before noon today とある。'}]},
{id:'l03',title:'Client Presentation',level:730,focus:'長めの会話・意図',turns:[
{who:'A',text:'Have you finished the slides for Friday’s client presentation?'},
{who:'B',text:'Almost. The sales figures are in place, but I am waiting for the design team to approve the new product images.'},
{who:'A',text:'We promised the client a preview on Thursday morning. Could you send me the draft tonight, even if the images are still temporary?'},
{who:'B',text:'Of course. I will replace the images after approval and send the final version tomorrow afternoon.'}],qs:[
{q:'What is preventing the slides from being final?',ch:['Missing sales figures','Unapproved product images','A change in the presentation date','The client’s comments'],a:1,skill:'詳細',ex:'design team to approve the new product images を待っている。'},
{q:'Why does the first speaker request a draft tonight?',ch:['The presentation is tonight.','The client expects a preview Thursday morning.','The sales team needs a printed copy.','The designer is leaving tomorrow.'],a:1,skill:'意図',ex:'Thursday morning のプレビューに間に合わせるため、仮画像でも今夜の下書きを求めた。'},
{q:'When will the final version be sent?',ch:['Tonight','Thursday morning','Tomorrow afternoon','Friday evening'],a:2,skill:'詳細',ex:'send the final version tomorrow afternoon とある。'}]},
{id:'l04',title:'Delivery Message',level:730,focus:'目的・推測',turns:[
{who:'Message',text:'Hello, this is Maya from Northline Delivery. I am calling about the display panels scheduled for your store opening. Our driver can reach your building by eight tomorrow morning, but the loading entrance will need to be unlocked. If that is too early, please call us before five today. Otherwise, we will keep the original delivery time of ten.'}],qs:[
{q:'What is the main purpose of the message?',ch:['To cancel the store opening','To offer an earlier delivery','To ask for payment','To report damaged panels'],a:1,skill:'目的',ex:'8時への前倒しが可能だと連絡している。'},
{q:'What must be ready if the earlier time is chosen?',ch:['A payment receipt','The unlocked loading entrance','A new set of panels','A signed advertisement'],a:1,skill:'推測',ex:'8時の配送なら loading entrance will need to be unlocked。'},
{q:'What will happen if the store does not request a change?',ch:['Delivery will be canceled.','The panels will arrive at ten.','The driver will arrive at five.','A different company will deliver.'],a:1,skill:'推測',ex:'Otherwise, we will keep the original delivery time of ten とある。'}]}
];
