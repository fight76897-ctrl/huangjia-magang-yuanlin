// These scenes read existing encounters only. A cancelled round never advances a story.
const stories={
  clubDance:{
    intro:'镜子上那两颗星是咱俩的站位。前八拍看我，后八拍我跟你。',
    first:'这回我能放心背对镜子了。迎新那天，咱俩站第一排！',
    win:'我刚才差点抢拍，是你那一下定格把我带回来了。',
    loss:'刚才咱俩都往左了，差点撞上。换个方向再磨一遍？',
    rematch:'星星换边了，这遍试试反过来跳。',again:'换边，别踩我鞋呀！'
  },
  clubBattle:{
    intro:'社里只剩一个独舞名额。四段歌，一段比一段快，敢接吗？',
    first:'独舞归你。我去找灯光组，最后那拍给你留束顶光。',
    win:'又是你收住了最后一拍。谢幕的时候带我一个吧。',
    loss:'这一轮我先拿下。下一段加速前，听听底鼓。',
    rematch:'上次那段歌还在。今天我把开头换了，你可别背拍子。',again:'这次我先出招。'
  },
  clubBasket:{
    intro:'我投篮前总要拍两下球，紧张的时候尤其管用。谁赢谁挑夜宵！',
    first:'头一回输给你。夜宵你挑，路上教我那招变向吧！',
    win:'你这一步晃得我连夜宵吃什么都忘了。',
    loss:'夜宵我挑！再来一场？我一抬手，你那边就空了。',
    rematch:'上回的水还没喝完呢。来，这球换我盯你。',again:'看我这次怎么防。'
  },
  clubBadminton:{
    intro:'我是小姚。嘉文的快门设成连拍了，你尽管往两边打，我追得上。',
    first:'你赢了！最后那一球还悬在网边，嘉文说他拍到了。',
    win:'这回连我扑空都被拍进去了。下次双打，咱俩站一边吧。',
    loss:'球还没掉一根毛呢。等我挪到边线，你再往另一边打。',
    rematch:'我又带了一筒球。今天换个角落发球。',again:'换个落点试试。'
  },
  clubTable:{
    intro:'我拿书签当记分条。你看，翻过来正好能写两列。',
    first:'书签第一行就写你的名字吧。今天你是擂主。',
    win:'你又守住了擂台。这张书签都快写满了。',
    loss:'这局我守擂。听见球落桌那一声再推，别着急。',
    rematch:'我把上回的比分夹在课本里了。今天接着往下记？',again:'这次我先发球。'
  },
  clubTennis:{
    intro:'场边那瓶冻柠茶是赌注。先赢两局的喝，输的跑腿。',
    first:'冻柠茶归你。你那记对角线，我连球影都没看见。',
    win:'又是你的茶。我得去练练反手了。',
    loss:'这瓶我先喝了。底线别站太靠前，给自己留半步。',
    rematch:'新开了一筒球。这次我先接发。',again:'换边，再来！'
  },
  badmintonRally:{
    intro:'我是小姚。场地空着呢，一起打两拍？',first:'手感来得真快。再打一局？',win:'这几拍落点真刁。',loss:'差一点点。换边再来？',
    rematch:'又见面了，还打这块场？',again:'好，换边！'
  },
  clubDragon:{
    intro:'最后一排的同学刚赶到，整条船齐了。听我的鼓，一起走！',
    first:'过线了！刚才岸上听着，十支桨入水只有一声。',
    win:'这回连收桨都齐。下场比赛，还是你坐这个位子。',
    loss:'船头偏了一点。先听清我喊哪边，齐桨的时候一起发力。',
    rematch:'救生衣晾干了，桨还给你留着。今天先换一边。',again:'听鼓，换舷！'
  },
  clubSwim:{
    intro:'看见最后那对红浮标了吗？从这里游过去，谁先到谁当领游。',
    first:'你先碰线！下回晨练你领游，我跟着你的水花走。',
    win:'我又只追到了你的水花。你换气越来越稳了。',
    loss:'我先到啦。别把气用尽，留一口给最后两次划水。',
    rematch:'红浮标还在原处。今天来比比谁的节奏更稳。',again:'水花小一点，走！'
  }
}

export function clubStory(kind,memory){
  const story=stories[kind]
  if(kind==='clubBattle'&&memory?.get('clubDanceWins'))return {...story,intro:'还记得镜子上那两颗星吗？今天不跳双人舞了，咱俩来场对决。'}
  if(kind==='clubDragon'&&memory?.has('dragon'))return {...story,intro:'上回你临时来救场，这回全队都点名要你。桨给你留好了！'}
  if(kind==='clubSwim'&&memory?.get('clubDragonWins'))return {...story,intro:'刚才在船上你跟鼓点跟得真稳。下水换气也试试那个节奏。'}
  return story
}
