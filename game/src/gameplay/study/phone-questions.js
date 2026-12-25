// Original practice for the phone. References support the concepts, not the question wording.
const subjects={phys:'生理学',chem:'生物化学',histology:'组织学与胚胎学',path:'病理学',mechanism:'病理生理学'}
const anatomy='https://openstax.org/books/anatomy-and-physiology-2e/pages/'
const biology='https://openstax.org/books/biology-2e/pages/'
const webpath='https://webpath.med.utah.edu/'
const ap=(title,page)=>({title:`OpenStax · Anatomy and Physiology 2e · ${title}`,url:anatomy+page})
const bio=(title,page)=>({title:`OpenStax · Biology 2e · ${title}`,url:biology+page})
const slide=(title,page)=>({title:`WebPath（犹他大学托管）· ${title}`,url:webpath+page+'.html'})
const exchange=ap('22.4 Gas Exchange','22-4-gas-exchange')
const transport=ap('22.5 Transport of Gases','22-5-transport-of-gases')

// As in medical-cards.js, choices start with the answer before presentation shuffles them.
function section(course,reference,rows){
  return rows.map(([key,question,answer,b,c,why])=>({
    id:`phone-${course}-${key}`,course,subject:subjects[course],question,answer,choices:[answer,b,c],why,
    source:{title:`原创练习 · 知识参考 · ${reference.title}`,url:reference.url}
  }))
}

export const phoneQuestions=[
  ...section('phys',ap('12.4 The Action Potential','12-4-the-action-potential'),[
    ['repolarization','神经轴突的动作电位越过峰值后，哪种离子流使膜内电位重新变负？',
      '钾离子外流','钠离子内流','钙离子内流',
      '电压门控钾通道较晚开放。钾离子向外移动，带走正电荷，推动膜复极。'],
    ['nodes','有髓神经纤维传导兴奋时，动作电位主要在哪些部位重新产生？',
      '相邻的郎飞结','髓鞘最厚处','髓鞘包裹段的中点',
      '髓鞘间断处是郎飞结。局部电流使下一处结区达到阈值，形成跳跃式传导。']
  ]),
  ...section('phys',ap('10.3 Muscle Fiber Contraction and Relaxation','10-3-muscle-fiber-contraction-and-relaxation'),[
    ['troponin','骨骼肌兴奋后，钙离子与细肌丝上的哪种蛋白结合，促使横桥结合位点暴露？',
      '肌钙蛋白','原肌球蛋白','肌球蛋白',
      '钙离子结合肌钙蛋白后，原肌球蛋白移位，肌球蛋白头便能与肌动蛋白结合。'],
    ['calcium-return','骨骼肌开始舒张时，肌浆中的钙离子主要被泵回哪里？',
      '肌浆网','横小管腔','突触间隙',
      '肌浆网回收钙离子，肌浆中的游离钙减少，原肌球蛋白重新遮挡横桥结合位点。']
  ]),
  ...section('phys',exchange,[
    ['oxygen-gradient','肺泡气的氧分压高于流入肺毛细血管的血液时，氧的净扩散方向如何？',
      '从肺泡进入血液','从血液进入肺泡','两向扩散量相等',
      '氧通过呼吸膜进行简单扩散。两侧氧分压不同，氧就从分压较高的一侧向较低的一侧净扩散。']
  ]),
  ...section('phys',transport,[
    ['carbon-carriage','组织产生的二氧化碳进入血液后，运输量最大的是哪种形式？',
      '碳酸氢根离子','物理溶解的二氧化碳','与血红蛋白结合的二氧化碳',
      '红细胞内的碳酸酐酶加快二氧化碳与水的反应。形成的碳酸解离，大部分二氧化碳以碳酸氢根形式运输。']
  ]),
  ...section('phys',ap('17.9 The Endocrine Pancreas','17-9-the-endocrine-pancreas'),[
    ['islet-beta','餐后血糖升高，胰岛中哪类细胞会增加胰岛素的分泌？',
      'β 细胞','α 细胞','δ 细胞',
      'β 细胞分泌胰岛素，促进骨骼肌等组织摄取葡萄糖。α 细胞分泌胰高血糖素，δ 细胞分泌生长抑素。'],
    ['fasting','两餐之间血糖下降，胰高血糖素会促进肝脏发生哪项变化？',
      '分解糖原并释放葡萄糖','加强糖原合成','抑制糖异生',
      '胰高血糖素促进肝糖原分解和糖异生，使肝脏向血液补充葡萄糖。']
  ]),

  ...section('chem',bio('3.4 Proteins','3-4-proteins'),[
    ['peptide','5 个氨基酸残基依次相连，形成一条不成环的直链五肽。主链有几个肽键？',
      '4 个','5 个','6 个',
      '相邻两个残基之间有一个肽键。直链的两端不相接，5 个残基之间共有 4 处连接。'],
    ['sequence','把一条多肽中第 8 位的甘氨酸换成丙氨酸，哪一级结构必然改变？',
      '一级结构','二级结构','四级结构',
      '一级结构记录氨基酸的排列顺序。替换一个残基就改变了序列，局部折叠是否改变还要看具体情况。'],
    ['helix','一段多肽形成 α 螺旋时，稳定这种局部构象的氢键主要形成在哪里？',
      '主链的羰基与酰胺氢之间','相邻侧链的两个甲基之间','两条链的末端羧基之间',
      '典型 α 螺旋中，一个残基的主链羰基氧与沿链向后第 4 个残基的主链酰胺氢形成氢键。']
  ]),
  ...section('chem',bio('3.5 Nucleic Acids','3-5-nucleic-acids'),[
    ['backbone','沿一条 DNA 单链追踪糖和磷酸交替排列的骨架，相邻核苷酸由什么键连接？',
      '磷酸二酯键','氢键','肽键',
      '磷酸基团连接一个糖的 3′ 位和相邻糖的 5′ 位。互补碱基之间的氢键则把两条链联系起来。']
  ]),
  ...section('chem',bio('3.3 Lipids','3-3-lipids'),[
    ['bilayer','磷脂双层的两侧都接触水，哪部分主要朝向双层内部？',
      '疏水的脂肪酸烃链','亲水的极性头部','带电的磷酸基团',
      '磷脂具有两亲性。极性头部朝向两侧的水，疏水尾部彼此相对，构成膜的内部。']
  ]),
  ...section('chem',bio('3.2 Carbohydrates','3-2-carbohydrates'),[
    ['glycogen','人体肝细胞和骨骼肌细胞用哪种高度分支的多糖储存葡萄糖？',
      '糖原','直链淀粉','纤维素',
      '糖原由许多葡萄糖残基组成，分支丰富。肝脏和骨骼肌是人体储存糖原的主要部位。']
  ]),
  ...section('chem',bio('7.3 Oxidation of Pyruvate and the Citric Acid Cycle','7-3-oxidation-of-pyruvate-and-the-citric-acid-cycle'),[
    ['citrate','三羧酸循环开始时，哪个四碳分子接受乙酰辅酶 A 的乙酰基，生成柠檬酸？',
      '草酰乙酸','琥珀酸','苹果酸',
      '四碳的草酰乙酸与二碳的乙酰基缩合，生成六碳的柠檬酸。循环末尾，苹果酸氧化再生草酰乙酸。']
  ]),
  ...section('chem',bio('7.4 Oxidative Phosphorylation','7-4-oxidative-phosphorylation'),[
    ['proton-flow','线粒体进行氧化磷酸化时，哪股离子流直接驱动 ATP 合酶合成 ATP？',
      '质子从膜间隙流回基质','质子从基质流向膜间隙','钠离子从胞质流入基质',
      '呼吸链在内膜两侧建立质子电化学梯度。质子经 ATP 合酶回到基质，释放的能量用于合成 ATP。']
  ]),

  ...section('histology',ap('4.2 Epithelial Tissue','4-2-epithelial-tissue'),[
    ['tissue-pseudostratified','气管上皮的细胞核高低不齐，有些细胞不到达腔面。哪一点说明它仍是单层上皮？',
      '每个细胞都接触基膜','每个细胞都有纤毛','细胞核都排成一行',
      '假复层柱状上皮的细胞高矮不同，细胞核看起来分成几排。判断层数要看各细胞与基膜的关系。'],
    ['tissue-goblet','小肠上皮中有一种散在的单细胞腺，顶部积聚黏液分泌颗粒。它叫什么？',
      '杯状细胞','平滑肌细胞','成纤维细胞',
      '杯状细胞夹在柱状上皮细胞之间，顶部富含分泌颗粒，向腔面释放黏液。'],
    ['tissue-urothelium','膀胱由空虚变为充盈时，表层细胞由隆起变扁，整层上皮也显得更薄。这是哪种上皮？',
      '变移上皮','单层扁平上皮','复层扁平上皮',
      '变移上皮又称尿路上皮。膀胱壁伸展时，表层细胞随之铺展，上皮的外观随充盈程度改变。']
  ]),
  ...section('histology',ap('4.3 Connective Tissue Supports and Protects','4-3-connective-tissue-supports-and-protects'),[
    ['tissue-cartilage','透明软骨基质中看不到血管。营养物质主要怎样到达软骨陷窝中的细胞？',
      '通过基质扩散','由陷窝内毛细血管输送','经中央管直接输送',
      '软骨组织内没有血管。营养物质要穿过细胞外基质，才能到达其中的软骨细胞。']
  ]),
  ...section('histology',ap('6.3 Bone Structure','6-3-bone-structure'),[
    ['tissue-bone','长骨骨干横切片中，骨陷窝围绕中央管呈同心圆排列。这样的排列常见于哪里？',
      '密质骨的骨单位','松质骨的骨小梁间隙','关节面的透明软骨',
      '密质骨的典型骨单位以中央管为中心，周围的骨板呈同心圆排列，骨细胞位于骨陷窝内。']
  ]),
  ...section('histology',ap('4.4 Muscle Tissue and Motion','4-4-muscle-tissue-and-motion'),[
    ['tissue-muscle','一张纵切片可见肌纤维有横纹、会分支，相邻细胞间还有闰盘。最符合哪种肌组织？',
      '心肌','骨骼肌','平滑肌',
      '心肌和骨骼肌都可见横纹。分支和闰盘有助于辨认心肌，平滑肌则没有明显横纹。']
  ]),
  ...section('histology',ap('28.2 Embryonic Development','28-2-embryonic-development'),[
    ['embryo-cleavage','受精卵早期连续卵裂，整体体积基本不变。单个卵裂球的平均体积如何变化？',
      '逐渐变小','逐渐变大','始终不变',
      '卵裂使细胞数量增加，原有的细胞质分给了更多细胞。整体体积变化很小，所以平均每个细胞更小。'],
    ['embryo-blastocyst','早期胚胎从实心的桑椹胚发育到胚泡，内部出现了什么标志性结构？',
      '充满液体的胚泡腔','闭合的神经管','成对的体节',
      '桑椹胚是一团紧密排列的细胞。液体积聚形成胚泡腔后，可区分内细胞群和外围的滋养层。'],
    ['embryo-streak','二胚层胚盘形成三胚层胚盘时，上胚层细胞主要经哪一结构向内迁移？',
      '原条','神经管','绒毛膜绒毛',
      '部分上胚层细胞经原条向内迁移，形成内胚层和中胚层。留在表面的细胞形成外胚层。'],
    ['embryo-neurulation','神经板两侧隆起，左右神经褶靠拢并融合。由此形成的管状结构将发育为哪一系统的主体？',
      '中枢神经系统','消化系统','泌尿系统',
      '神经褶融合形成神经管。神经管的头端膨大形成脑泡，其余部分主要发育为脊髓。'],
    ['embryo-notochord','追踪脊索的发育去向，成年人的椎间盘中哪一部分与它直接相关？',
      '髓核','纤维环','软骨终板',
      '脊索位于神经管腹侧。椎间盘中央的髓核来自胚胎期脊索。']
  ]),
  ...section('histology',ap('28.3 Fetal Development','28-3-fetal-development'),[
    ['embryo-shunt','胎儿循环中，血液从右心房直接流入左心房，要通过哪个通道？',
      '卵圆孔','动脉导管','静脉导管',
      '卵圆孔直接连通两心房。动脉导管连接肺动脉与主动脉，静脉导管则让部分脐静脉血绕过肝内毛细血管。']
  ]),

  ...section('path',slide('Cell Injury · Atrophy, muscle fibers, microscopic','CINJHTML/CINJ001'),[
    ['atrophy','一块骨骼肌的肌纤维数目基本不变，部分纤维的直径却明显变小。这些纤维发生了什么变化？',
      '萎缩','增生','化生',
      '这组观察中，变小的是原有肌纤维的体积。成熟细胞体积缩小是细胞萎缩的表现。']
  ]),
  ...section('path',slide('Cell Injury · Metaplasia, squamous, larynx, microscopic','CINJHTML/CINJ009'),[
    ['metaplasia','长期刺激下，喉部一片原有的呼吸上皮被成熟的复层扁平上皮取代。这个过程叫什么？',
      '鳞状上皮化生','上皮细胞肥大','上皮细胞萎缩',
      '关键在于局部上皮的分化类型发生了改变。一种成熟的细胞类型被另一种成熟类型取代，称为化生。']
  ]),
  ...section('path',slide('Cell Injury · Steatosis, liver, microscopic','CINJHTML/CINJ035'),[
    ['steatosis','观察肝脏脂肪变的教学切片，体积较大的脂滴主要积聚在哪里？',
      '肝细胞的胞质内','肝细胞的细胞核内','肝血窦的管腔内',
      '脂肪变是脂质在细胞内异常积聚。常规切片中，肝细胞胞质里可见脂滴留下的透明空泡。']
  ]),
  ...section('path',slide('Cell Injury · Hemosiderosis of liver, iron stain, microscopic','CINJHTML/CINJ042'),[
    ['iron','肝组织切片经普鲁士蓝染色，部分巨噬细胞内的色素颗粒呈蓝色。哪种色素最符合这一特征？',
      '含铁血黄素','脂褐素','黑色素',
      '普鲁士蓝反应能显示组织中沉积的铁。含铁血黄素含有可被这种方法显示的铁，因而呈蓝色。']
  ]),
  ...section('path',slide('Cell Injury · Dystrophic calcification, stomach, microscopic','CINJHTML/CINJ047'),[
    ['calcification','胃壁局部受损后，钙盐沉积在原有受损组织中。按沉积部位和损伤的关系，这种钙化叫什么？',
      '营养不良性钙化','转移性钙化','生理性骨矿化',
      '营养不良性钙化发生在原先已有损伤的部位。这里判断的依据是钙盐沉积与局部组织损伤的联系。']
  ]),
  ...section('path',slide('Inflammation · Margination and diapedesis of neutrophils, microscopic','INFLHTML/INFL007'),[
    ['diapedesis','炎症时，一个白细胞先靠近小静脉壁，随后穿过血管壁到达周围组织。后一步称为什么？',
      '白细胞游出','白细胞边集','白细胞吞噬',
      '边集指白细胞移向血流边缘。白细胞穿过血管壁、离开血管腔的过程称为游出。']
  ]),
  ...section('path',slide('Atherosclerosis · Aorta, atheromatous plaque, high power microscopic','ATHHTML/ATH019'),[
    ['foam','动脉粥样斑块中的一部分巨噬细胞呈泡沫状。形成这一外观的物质主要是什么？',
      '胞质内的脂质','胞质内的含铁血黄素','胞质内的胆色素',
      '巨噬细胞摄取脂质后，胞质内出现许多细小脂滴，镜下呈泡沫状，因此被称为泡沫细胞。']
  ]),
  ...section('path',slide('Atherosclerosis · Recent thrombus with lines of Zahn, microscopic','ATHHTML/ATH031'),[
    ['lamination','一份血栓切片中，富含红细胞的深色带与浅色带交替出现。浅色带主要由什么组成？',
      '血小板和纤维蛋白','红细胞和血红蛋白','成纤维细胞和胶原纤维',
      '血小板和纤维蛋白聚集形成浅色带，富含红细胞的部分颜色较深。两者交替形成血栓的层状纹理。']
  ]),

  ...section('mechanism',ap('26.5 Disorders of Acid-Base Balance','26-5-disorders-of-acid-base-balance'),[
    ['acid-breathing','单纯代谢性酸中毒发生后，呼吸系统如何代偿，才能减轻血液 pH 的下降？',
      '增加肺泡通气，排出更多二氧化碳','减少肺泡通气，保留更多二氧化碳','保持肺泡通气和二氧化碳排出量不变',
      '肺泡通气增加使血中二氧化碳分压下降，碳酸相应减少，缓冲了原发代谢变化对 pH 的影响。'],
    ['renal-compensation','单纯呼吸性酸中毒持续一段时间后，肾脏的代偿作用会使血浆碳酸氢根浓度怎样变化？',
      '升高','降低','保持原值',
      '肾脏加强排酸并保留更多碳酸氢根，有助于抵消二氧化碳潴留引起的酸化。']
  ]),
  ...section('mechanism',ap('3.1 The Cell Membrane','3-1-the-cell-membrane'),[
    ['hypertonicity','细胞外液因失水变成高张液，主要溶质短时间内不能自由跨膜。细胞体积会怎样变化？',
      '水移出，体积缩小','水移入，体积增大','水无净移动，体积不变',
      '细胞外液的有效渗透压较高，水经细胞膜向细胞外净移动，细胞因失水而缩小。']
  ]),
  ...section('mechanism',ap('26.2 Water Balance','26-2-water-balance'),[
    ['water-retention','失水使血浆渗透压升高，抗利尿激素释放增加。集合管上皮发生哪种改变有助于保水？',
      '管腔侧膜上的水通道增多','管腔侧膜上的水通道减少','管腔侧膜对水的通透性降低',
      '抗利尿激素促进水通道蛋白插入集合管上皮的管腔侧膜，水更容易被重吸收，尿中失水量随之减少。']
  ]),
  ...section('mechanism',ap('26.1 Body Fluids and Fluid Compartments','26-1-body-fluids-and-fluid-compartments'),[
    ['pulmonary-pressure','左心室泵血功能减弱，肺静脉血液回流受阻。哪项压力变化会直接促进液体从肺毛细血管滤出？',
      '肺毛细血管内静水压升高','肺毛细血管内静水压降低','血浆胶体渗透压升高',
      '血液在肺循环淤积，肺毛细血管内静水压随之升高。向外滤出的液体超过组织清除能力时，就容易形成肺水肿。']
  ]),
  ...section('mechanism',ap('20.4 Homeostatic Regulation of the Vascular System','20-4-homeostatic-regulation-of-the-vascular-system'),[
    ['baroreflex','血容量突然减少使动脉压下降。压力感受性反射如何改变传入信号和交感神经活动？',
      '传入放电减少，交感活动增强','传入放电增加，交感活动增强','传入放电减少，交感活动减弱',
      '动脉壁受到的牵张减小，压力感受器放电减少。交感神经活动反射性增强，有助于维持动脉压。']
  ]),
  ...section('mechanism',exchange,[
    ['local-hypoxia','一小片肺泡通气不足，局部肺泡氧分压降低。邻近肺小动脉的哪种反应有助于改善通气与血流的匹配？',
      '收缩，使流向该区的血量减少','舒张，使流向该区的血量增加','管径不变，使血流分配保持原状',
      '通气不足的肺泡附近，肺小动脉会收缩。这样能把部分血流重新分配到通气较好的区域。']
  ]),
  ...section('mechanism',transport,[
    ['bohr','局部组织酸性代谢产物增多，毛细血管血液 pH 降低。在相同氧分压下，血红蛋白与氧的关系怎样改变？',
      '亲和力降低，更易释放氧','亲和力升高，更难释放氧','亲和力不变，释氧不受影响',
      '血液 pH 下降会降低血红蛋白对氧的亲和力，使氧更容易在组织中释放。这是波尔效应的表现。']
  ])
]
