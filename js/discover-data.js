/* 即搭活动发现 · 演示数据
 * 分类、排序与字段沿用首页推荐活动、初版活动原型和快匹配浏览页的口径；不承载账单信息。
 * 所有场次按打开页面的当天动态顺延，方便稳定演示状态、附近与时间筛选。
 */
(function () {
  'use strict';

  const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  const pad2 = value => String(value).padStart(2, '0');
  const BASE = new Date();
  BASE.setHours(0, 0, 0, 0);

  const categories = [
    { key: 'all', label: '全部' },
    { key: 'sport', label: '运动' },
    { key: 'food', label: '吃饭' },
    { key: 'study', label: '学习' },
    { key: 'fun', label: '娱乐' },
    { key: 'travel', label: '出行' },
    { key: 'hobby', label: '兴趣' },
    { key: 'life', label: '生活' }
  ];

  const featuredIds = ['autumn-hike', 'mystery-night', 'citywalk-laomendong', 'music-festival'];

  const rawActivities = [
    {
      id: 'autumn-hike',
      title: '栖霞山看枫叶 · 周日拼车往返',
      category: 'travel', categoryLabel: '出行', subLabel: '周末远足',
      image: './assets/discover/autumn-hike.webp', imageMobile: './assets/discover/autumn-hike-960.webp',
      imageSmall: './assets/discover/autumn-hike-720.webp',
      imageAlt: '秋日红叶掩映的林间步道，栖霞山拼车看枫叶活动封面',
      imagePosition: '50% 46%',
      dayOffset: 2, start: '08:30', end: '15:30',
      place: '仙林校区南门', dest: '栖霞山风景区', distanceKm: 8.6,
      joined: 2, total: 4,
      host: { name: '陈屿', level: 'Lv.4', sameSchool: true, avatar: './assets/discover/avatar-east.webp' },
      tags: ['自驾有车', '轻松路线', '同学同行'],
      summary: '陈屿开车往返，想找两位同学一起，路上有伴，也能帮忙看导航。',
      description: '从仙林校区南门出发，车程约 40 分钟。到景区后沿主环线慢慢走，打卡红叶大道，中途随时停。全程以轻松散步为主，新手也能跟上。',
      note: '山里信号一般，出发前会在出发提醒里同步车牌与位置。'
    },
    {
      id: 'music-festival',
      title: '咪豆音乐节 · 拼票拼车',
      category: 'fun', categoryLabel: '娱乐', subLabel: '音乐现场',
      image: './assets/discover/music-festival.webp', imageMobile: './assets/discover/music-festival-960.webp',
      imageSmall: './assets/discover/music-festival-720.webp',
      imageAlt: '音乐节舞台灯光与人群，咪豆音乐节拼票拼车活动封面',
      imagePosition: '50% 46%',
      dayOffset: 1, start: '13:00', end: '22:00',
      place: '溧水天生桥景区', dest: '咪豆音乐节现场', distanceKm: 32,
      joined: 8, total: 8, status: 'talking',
      host: { name: '赵一', level: 'Lv.4', sameSchool: false, avatar: './assets/discover/avatar-west.webp' },
      tags: ['早鸟票', '拼车', '轻摇滚'],
      summary: '早鸟票和拼车都安排好了，想再找几位同频的乐迷一起从仙林出发，现场一起蹦。',
      description: '13:00 在仙林地铁站集合，拼车前往天生桥景区。演出阵容以轻摇滚和独立乐队为主，散场后统一返程。',
      note: '当前已满员，仍可申请候补；有人退出时按候补顺序联系，请保持站内消息畅通。'
    },
    {
      id: 'museum-exhibition',
      title: '南京博物院「无尽藏」特展 · 周六下午',
      category: 'hobby', categoryLabel: '兴趣', subLabel: '看展',
      image: './assets/discover/museum.webp', imageSmall: './assets/discover/museum-720.webp',
      imageAlt: '美术馆展厅外立面，南京博物院看展活动封面',
      imagePosition: '50% 50%',
      dayOffset: 1, start: '14:00', end: '17:00',
      place: '南京博物院 · 正门安检口', dest: '南京博物院', distanceKm: 9.5,
      joined: 3, total: 4,
      host: { name: '周予', level: 'Lv.4', sameSchool: false, avatar: './assets/discover/avatar-north.webp' },
      tags: ['需实名预约', '可拼讲解', '慢慢看'],
      summary: '特展已经约到周六下午场，多约了两个名额。想找人一起看，边看边聊，比一个人逛更有意思。',
      description: '13:50 在正门安检口集合，14:10 先看「无尽藏」特展，15:40 后自由逛其他展厅。喜欢安静看展、也愿意分享一两句感受的人都很欢迎。',
      note: '特展需实名预约，报名通过后请按发起人提示完成入馆预约。'
    },
    {
      id: 'citywalk-laomendong',
      title: '老门东 Citywalk + 人像互拍',
      category: 'life', categoryLabel: '生活', subLabel: 'Citywalk',
      image: './assets/discover/citywalk.webp', imageMobile: './assets/discover/citywalk-960.webp',
      imageSmall: './assets/discover/citywalk-720.webp',
      imageAlt: '暖阳下的城市街巷，老门东 Citywalk 与街拍活动封面',
      imagePosition: '50% 50%',
      dayOffset: 1, start: '15:30', end: '19:30',
      place: '老门东牌坊下', dest: '老门东历史街区', distanceKm: 6.2,
      joined: 3, total: 5,
      host: { name: '徐然', level: 'Lv.4', sameSchool: true, avatar: './assets/discover/avatar-center.webp' },
      tags: ['Citywalk', '会拍照', '轻松走'],
      summary: '从牌坊下集合，沿着青砖小巷慢慢走，遇到好光线就停下来互拍。不会摆姿势也没关系。',
      description: '路线约 4 公里，不赶时间。可以带相机，也可以用手机；傍晚在城墙边看落日，结束后可顺路一起吃晚饭。',
      note: '集合点是人流较大的公共区域，认准发起人的头像和当日穿搭提示。'
    },
    {
      id: 'mystery-night',
      title: '「迷雾剧场」《年轮》6 人本',
      category: 'fun', categoryLabel: '娱乐', subLabel: '剧本杀',
      image: './assets/discover/mystery-night.webp', imageMobile: './assets/discover/mystery-night-960.webp',
      imageSmall: './assets/discover/mystery-night-720.webp',
      imageAlt: '暖光下的室内聚会场景，剧本杀活动封面',
      imagePosition: '50% 48%',
      dayOffset: 1, start: '19:00', end: '23:00',
      place: '仙林金鹰 3F · 迷雾剧场', dest: '迷雾剧场', distanceKm: 1.8,
      joined: 3, total: 6,
      host: { name: '张允诺', level: 'Lv.5', sameSchool: true, avatar: './assets/discover/avatar-north.webp' },
      tags: ['硬核推理', '审核制', '本校优先'],
      summary: '本子和场地都已订好，6 人硬核推理《年轮》，新手也能跟。现在 3 人已确认，还差 3 位。',
      description: '希望来的人能全程参与、不中途跳车。19:00 准时开本，中途可以休息，23:00 复盘结束后可一起去夜宵。无需经验，能读本就可以。',
      note: '活动为审核制，提交报名后由发起人确认，通过后才占名额。'
    },
    {
      id: 'beginner-boardgame',
      title: '新手桌游局：第一次玩也能轻松加入',
      category: 'fun', categoryLabel: '娱乐', subLabel: '桌游',
      image: './assets/discover/boardgame.webp', imageSmall: './assets/discover/boardgame-720.webp',
      imageAlt: '朋友围坐桌游桌，桌上摆着卡牌与棋盘',
      imagePosition: '50% 52%',
      dayOffset: 1, start: '19:00', end: '21:30',
      place: '桌游社活动室', dest: '桌游社活动室', distanceKm: 0.6,
      joined: 4, total: 6,
      host: { name: '小林', level: 'Lv.3', sameSchool: true, avatar: './assets/discover/avatar-west.webp' },
      tags: ['新手友好', '轻策桌游', '零基础'],
      summary: '不拼酒、不硬聊，选的都是规则简单的轻策桌游，现场有人带着学，第一次来也能很快上手。',
      description: '19:00 先到先选游戏，19:15 开始第一局，中途可以换桌。活动室有饮水机，建议自带水杯。21:30 左右结束，想续摊的可以自己约夜宵。',
      note: '场地最多容纳 6 人，请确认能到场再报名。'
    },
    {
      id: 'autumn-campus-walk',
      title: '秋日校园漫步',
      category: 'life', categoryLabel: '生活', subLabel: '校园漫步',
      image: './assets/discover/campus-walk.webp',
      imageAlt: '洒满阳光的校园道路，秋日校园漫步活动封面',
      imagePosition: '50% 50%',
      dayOffset: 1, start: '16:00', end: '17:30',
      place: '仙林校区东门', dest: '校园环线', distanceKm: 0.2,
      joined: 3, total: 8,
      host: { name: '雨桐', level: 'Lv.4', sameSchool: true, avatar: './assets/discover/avatar-center.webp' },
      tags: ['校园小路', '摄影随行', '轻松走'],
      summary: '从东门出发，沿着最舒服的一条校园小路走一圈，看看最近校园里又新开了什么。',
      description: '不赶路，不点名，想拍照就停下来。路线约 3 公里，适合刚下课想透透气的你。走完如果还聊得来，可以一起去食堂吃晚饭。',
      note: '报名后可在出发提醒里查看实时集合点。'
    },
    {
      id: 'sunset-basketball',
      title: '夕阳下的半场球',
      category: 'sport', categoryLabel: '运动', subLabel: '篮球',
      image: './assets/discover/basketball.webp',
      imageAlt: '阳光下的校园篮球场，夕阳下的半场球活动封面',
      imagePosition: '50% 50%',
      dayOffset: 1, start: '17:30', end: '20:00',
      place: '东区篮球场', dest: '东区篮球场', distanceKm: 0.4,
      joined: 6, total: 8,
      host: { name: '阿远', level: 'Lv.5', sameSchool: true, avatar: './assets/discover/avatar-east.webp' },
      tags: ['半场 3V3', '自带水', '新手可来'],
      summary: '傍晚的风刚好，来打一场不赶时间的半场球。水平不限，大家轮流上，输的下场歇一会儿。',
      description: '17:30 开始热身，18:00 分组打半场。自带水、穿运动鞋，现场分队，不固定队友。打到天黑收球，想继续聊天的可以一起去食堂。',
      note: '如遇下雨顺延，会在活动通知里提前通知。'
    },
    {
      id: 'book-exchange',
      title: '校园图书交流会',
      category: 'hobby', categoryLabel: '兴趣', subLabel: '读书',
      image: './assets/discover/book-exchange.webp', imageSmall: './assets/discover/book-exchange-720.webp',
      imageAlt: '桌面上摊开的书与笔记本，校园图书交流活动封面',
      imagePosition: '50% 50%',
      dayOffset: 2, start: '14:30', end: '16:00',
      place: '大学生活动中心', dest: '大学生活动中心', distanceKm: 0.5,
      joined: 6, total: 8,
      host: { name: '小许', level: 'Lv.3', sameSchool: true, avatar: './assets/discover/avatar-pet.webp' },
      tags: ['带一本旧书', '自由交换', '提供茶饮'],
      summary: '带一本你读过的旧书来，在扉页写一句话，换一本别人的心头好回去。没有指定书单，什么都可以。',
      description: '先花十分钟介绍自己的书，再自由交换。现场会准备茶饮和便签，换完书可以坐下来读一会儿，也可以聊聊最近在看的作者。',
      note: '请确保交换的书页完整、无明显污损。'
    },
    {
      id: 'hotpot-dinner',
      title: '天冷了，一起去吃顿火锅',
      category: 'food', categoryLabel: '吃饭', subLabel: '火锅',
      image: './assets/discover/hotpot.webp',
      imageAlt: '暖光下的餐桌与晚餐，周末一起吃火锅活动封面',
      imagePosition: '50% 50%',
      dayOffset: 2, start: '18:00', end: '20:00',
      place: '海底捞（万达广场店）门口', dest: '海底捞（万达广场店）', distanceKm: 1.6,
      joined: 3, total: 6,
      host: { name: '苏苏', level: 'Lv.4', sameSchool: true, avatar: './assets/discover/avatar-pet.webp' },
      tags: ['可备注忌口', '不限辣度', '轻松社交'],
      summary: '天冷了，一起吃顿热乎的火锅！锅底和菜品到店一起商量，忌口可以提前在报名备注里说。',
      description: '从校门口一起出发，到店后慢慢点菜。不拼酒，边吃边聊，想认识新朋友又不想尬聊的人很适合来。',
      note: '报名通过后请备注忌口和辣度，集合地点会在出发提醒里同步。'
    },
    {
      id: 'campus-photo-walk',
      title: '校园摄影散步',
      category: 'hobby', categoryLabel: '兴趣', subLabel: '摄影',
      image: './assets/discover/photo-walk.webp', imageSmall: './assets/discover/photo-walk-720.webp',
      imageAlt: '落叶与苔藓倒映在水洼里，校园摄影散步的秋日画面',
      imagePosition: '50% 50%',
      dayOffset: 2, start: '18:30', end: '20:00',
      place: '图书馆南门', dest: '校园落日机位', distanceKm: 0.4,
      joined: 5, total: 10,
      host: { name: '雨桐', level: 'Lv.4', sameSchool: true, avatar: './assets/discover/avatar-center.webp' },
      tags: ['手机也能拍', '落日机位', '边拍边聊'],
      summary: '不聊参数，只找好看的光。手机、相机、拍立得都欢迎，边走边拍，顺便把校园的秋天留住。',
      description: '18:30 图书馆南门集合，先拍一会儿建筑和树影，再往操场方向追落日。会分享几个简单构图小技巧，不保证出片，但保证走得舒服。',
      note: '请勿攀爬、踩踏草坪或进入教学禁区拍摄。'
    },
    {
      id: 'afternoon-study',
      title: '午后自习小组，一起把期末计划写完',
      category: 'study', categoryLabel: '学习', subLabel: '自习',
      image: './assets/discover/study.webp',
      imageAlt: '安静的图书馆自习区，期末自习小组活动封面',
      imagePosition: '50% 50%',
      relative: { start: -45, end: 105 },
      status: 'ongoing',
      place: '校园咖啡馆 · 靠窗长桌', dest: '校园咖啡馆 · 靠窗长桌', distanceKm: 0.3,
      joined: 3, total: 5,
      host: { name: '青禾', level: 'Lv.4', sameSchool: true, avatar: './assets/discover/avatar-north.webp' },
      tags: ['安静自习', '插座充足', '可拼咖啡'],
      summary: '期末周不想一个人拖延，就带电脑和计划本一起来。先写 25 分钟，再休息 5 分钟，互相监督。',
      description: '到店后先各自列今天的三个小目标，然后安静自习。学累了可以小声交流，但不讨论与学习无关的事。插座有限，建议带满电设备。',
      note: '到店后请保持小声交流，咖啡与餐点按店内要求自行点单。'
    }
  ];

  function minutesOf(time) {
    const [hours, minutes] = String(time).split(':').map(Number);
    return (hours || 0) * 60 + (minutes || 0);
  }

  function dateAt(offset, time) {
    const date = new Date(BASE);
    date.setDate(date.getDate() + Number(offset || 0));
    date.setMinutes(minutesOf(time));
    date.setSeconds(0, 0);
    return date;
  }

  const activities = rawActivities.map((item, index) => {
    const now = new Date();
    const startDate = item.relative
      ? new Date(now.getTime() + item.relative.start * 60000)
      : dateAt(item.dayOffset, item.start);
    const endDate = item.relative
      ? new Date(now.getTime() + item.relative.end * 60000)
      : dateAt(item.dayOffset, item.end);
    const start = pad2(startDate.getHours()) + ':' + pad2(startDate.getMinutes());
    const end = pad2(endDate.getHours()) + ':' + pad2(endDate.getMinutes());
    const weekday = WEEKDAYS[startDate.getDay()];
    const monthDay = `${pad2(startDate.getMonth() + 1)}.${pad2(startDate.getDate())}`;
    const dayOffset = item.relative ? 0 : item.dayOffset;
    const relativeDay = dayOffset === 0 ? '今天' : dayOffset === 1 ? '明天' : weekday;
    const nextDay = endDate.getDate() !== startDate.getDate() ? '次日 ' : '';
    return {
      ...item,
      _order: index,
      start,
      end,
      baseJoined: item.joined,
      startDate,
      endDate,
      startTimestamp: startDate.getTime(),
      endTimestamp: endDate.getTime(),
      weekday,
      monthDay,
      dayOffset,
      dayKey: `${startDate.getFullYear()}-${pad2(startDate.getMonth() + 1)}-${pad2(startDate.getDate())}`,
      dateShort: `${relativeDay} ${monthDay}`,
      datePill: { day: pad2(startDate.getDate()), month: MONTHS[startDate.getMonth()], weekday },
      whenShort: `${relativeDay} ${monthDay} ${start}-${end}`,
      whenLong: `${startDate.getMonth() + 1}月${startDate.getDate()}日 ${weekday} · ${start} - ${nextDay}${end}`,
      isWeekend: [0, 6].includes(startDate.getDay()),
      project: item.subLabel,
      gender: item.gender || '不限',
      minCredit: typeof item.minCredit === 'number' ? item.minCredit : 0,
      featured: featuredIds.includes(item.id)
    };
  });

  window.JIDA_DISCOVER = {
    activities,
    categories,
    featuredIds,
    helpers: { pad2, minutesOf, dateAt }
  };
})();
