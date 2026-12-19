import fs from 'node:fs';
const kpPath='content/knowledge/math.json';
const kps=JSON.parse(fs.readFileSync(kpPath,'utf8'));
const cards=kps.map((k,i)=>{
 const name=k.name, desc=k.description;
 const formula = desc.match(/\$[^$]+\$/g)?.slice(0,2) ?? [];
 const formulas=formula.map((expr,j)=>({expr,condition:'按题设定义域与适用条件使用',pitfall:'先核对符号、范围及边界，避免把必要条件当充分条件'}));
 const steps=['审题：写出已知量、目标量与定义域/取值范围','起手：选对应定义或基本公式，统一符号和单位','计算：逐步代入并化简，每一步保留关键中间量','验算：检查边界、符号、单位及结果是否满足题设'];
 const calcTraps=['忽略定义域、分母非零或根式非负等前提','套公式前未确认角度、下标、参数范围等适用条件','中间步骤跳算导致符号、括号或单位错误','只验算数值不回代题设，漏掉增根或端点'];
 return { ...k, studyCard:{kind:'math_physics',essence:`${name}的核心是围绕定义、关键公式和适用边界建立稳定的解题流程。${desc.slice(0,90)}`,formulas,steps,calcTraps,microTip:`先写条件，再列式；最后回代检查边界。`}};
});
fs.writeFileSync(kpPath,JSON.stringify(cards,null,2)+'\n');
const qs=[]; const templates=[
 ['代数基础','计算 $3^2-4\\times(-2)$。','15','先算乘法 $-4\\times(-2)=8$，再算 $9+8=17$。'],
 ['函数定义域','函数 $f(x)=\\sqrt{5-2x}$ 的定义域端点是多少？','\\dfrac{5}{2}','根式内 $5-2x\\ge0$，故 $x\\le5/2$。'],
 ['一元二次','方程 $x^2-5x+6=0$ 的两根之和为多少？','5','由韦达定理，两根之和为 $-b/a=5$。'],
 ['等差数列','等差数列首项 2、公差 3，求第 6 项。','17','$a_6=2+5\\times3=17$。'],
 ['等比数列','等比数列首项 3、公比 2，求前 4 项和。','45','$S_4=3(2^4-1)/(2-1)=45$。'],
 ['三角恒等式','已知 $\\sin\\theta=3/5$ 且 $\\theta$ 为锐角，求 $\\cos\\theta$。','4/5','由 $\\sin^2\\theta+\\cos^2\\theta=1$，锐角取正得 $4/5$。'],
 ['导数','求 $f(x)=x^3$ 在 $x=2$ 处的导数值。','12',"$f'(x)=3x^2$，所以 $f'(2)=12$。"],
 ['向量','向量 $(2,1)$ 与 $(3,-2)$ 的数量积为多少？','4','$2\\times3+1\\times(-2)=4$。'],
 ['解析几何','直线 $2x-y+1=0$ 的斜率是多少？','2','化为 $y=2x+1$，斜率为 2。'],
 ['概率','掷一枚公平骰子，点数为偶数的概率是多少？','1/2','偶数有 2、4、6，共 3 个，概率 $3/6=1/2$。']
];
for(let i=0;i<40;i++){const t=templates[i%templates.length]; const id=`math-calc-${String(i+1).padStart(3,'0')}`; qs.push({id,subjectId:'math',kpIds:[kps[i%kps.length].id],type:'fill',difficulty:1+(i%4),stem:`【${t[0]}·纯计算】${t[1]}`,blanks:[{accept:[t[2].replaceAll('\\','')],hint:'按“写公式—代入—化简—验算”四步作答'}],reference:t[3],explanation:`计算拆步：${t[3]} 注意保留中间式并检查结果。`,source:'数学计算拆步专项'});}
fs.writeFileSync('content/questions/math-calc-drill.json',JSON.stringify(qs,null,2)+'\n');
