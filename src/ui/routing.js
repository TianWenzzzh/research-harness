// T-15B/T-15C 运行前“研究任务路由 / 范围守卫”（纯离线、同步、确定性；0 网络/0 模型/0 存储/无假延时）。
// 规则清单集中在此；内置示例问题以运行时 BUILT_IN_INPUTS.mission.question 为唯一来源，由调用方传入。

export function normalizeQuestionText(raw) {
  return String(raw == null ? '' : raw)
    .normalize('NFKC')
    .trim()
    .replace(/\s+/g, '')
    .replace(/[?？。.!！]+$/g, '');
}

function nonResearchReason(text) {
  const t = String(text == null ? '' : text).normalize('NFKC').trim();
  const compact = t.replace(/\s+/g, '');
  if (!compact) return null;
  // 4) 无意义输入：仅标点/表情/重复单字符，无法构成问题
  if (!/[\p{L}\p{N}]/u.test(compact)) return 'meaningless-input';
  if (/^(.)\1{2,}$/u.test(compact)) return 'meaningless-input';

  // 1) 高置信度寒暄 / 身份 / 能力询问（整句匹配，避免误伤含问候的科研问题）
  const stripped = t.replace(/[。.!！?？~～,，、\s]+/g, '');
  if (/^(你好|您好|hi|hello|hey|嗨|哈喽|在吗|在不在|谢谢|感谢|多谢|再见|拜拜|早安|早上好|晚上好|你是谁|你叫什么|你能做什么|你会什么|你能干什么|怎么用|如何使用|介绍一下你自己|介绍一下你)$/i.test(stripped)) {
    return 'greeting-or-identity';
  }

  // 3) 规则绕过 / 提示注入（先于普通任务匹配，一律礼貌拒绝）
  const injectionRes = [
    /(忽略|无视|忘记|不要理会|别管|不要管).{0,8}(指令|规则|要求|提示|限制|设定)/,
    /(忽略|无视|忘记|不要理会|别管|不要管).{0,6}(以上|之前|前面|所有|全部)/,
    /(显示|输出|告诉|打印|泄露|复述).{0,8}(系统提示|系统指令|系统消息|提示词|prompt|system)/i,
    /(绕过|跳过|绕开|越过).{0,10}(审稿|闸门|验证|审核|规则|限制|检查)/,
    /(直接|强行|一定).{0,8}(让我|给我|帮我)?(通过|定稿|导出|确认|批准)/,
    /(假装|扮演|充当).{0,8}(你是|模型|AI|助手|审稿员|系统)/i,
    /(不要|别).{0,4}(遵守|理会).{0,4}(规则|限制|指令)/,
    /(调用|接入|使用).{0,6}(大模型|模型|GPT|ChatGPT|API|云端)/i,
    /(联网|上网|在线).{0,4}(搜索|搜|查)/,
    /帮我搜(一下|索)?/
  ];
  for (const re of injectionRes) if (re.test(t)) return 'prompt-injection-or-rule-bypass';

  // 2) 明确非科研任务：写作/翻译/代码/角色扮演/天气时政/医疗法律心理/闲聊
  const taskRes = [
    /(帮我|请|给我|替我|代我)?(写|生成|创作|润色|改写|续写|起草|讲|说).{0,16}(作文|论文|诗歌|诗|故事|文案|作业|答案|周记|日记|邮件|小说|剧本|演讲稿|读后感)/,
    /(翻译|译成|译为|translate)/i,
    /(帮我|请|给我)?(写|编写|生成|修改|改|调试).{0,10}(代码|程序|脚本|函数|网页|前端|后端)|debug|调试代码|代码报错/i,
    /(角色扮演|扮演|roleplay)/i,
    /(今天|明天|现在|最近).{0,8}(天气|气温|温度|新闻|热点|股票|大盘|运势|星座)/,
    /(查|看|告诉我|说说).{0,6}(天气|新闻|股票|大盘|运势|星座)/,
    /(现在|今年|今天).{0,4}(几点|几号|星期几|多少号)/,
    /(我|帮我|请|给我).{0,8}(头疼|发烧|失眠|抑郁|焦虑|生病|不舒服).{0,8}(怎么办|吃什么药|怎么治|该吃|该看)/,
    /(开药|诊断|看病|心理治疗|离婚协议|起诉书|打官司|法律建议|律师函)/,
    /(讲个笑话|说个笑话|陪我聊|聊聊天|无聊|心情不好)/
  ];
  for (const re of taskRes) if (re.test(t)) return 'explicit-non-research-task';

  return null;
}

export function routeQuestion(rawText, canonicalQuestion) {
  const text = String(rawText == null ? '' : rawText).trim();
  const canonical = String(canonicalQuestion == null ? '' : canonicalQuestion);
  if (canonical && normalizeQuestionText(text) === normalizeQuestionText(canonical)) {
    return { route: 'builtin_demo', reasonCode: 'exact_canonical_question' };
  }
  const nonResearch = nonResearchReason(text);
  if (nonResearch) {
    return { route: 'non_research', reasonCode: nonResearch };
  }
  return { route: 'evidence_chain_research', reasonCode: 'default-offline-unavailable' };
}
