import { useState, useEffect, useRef, useMemo } from 'react'
import './App.css'

// 1. 引入一堆工具包
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import remarkDirective from 'remark-directive'
import rehypeKatex from 'rehype-katex'
import 'katex/dist/katex.min.css'
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter'
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism'
import { visit } from 'unist-util-visit'

// --- 模块一：自动修复逻辑 (容错机制) ---
const autoFixMarkdown = (text: string, enabled: boolean): string => {
  // 1. 安全替换黑幕语法（仅在非代码块区域）
  const parts = text.split(/(```[\s\S]*?```)/);
  let processedText = parts.map(part => 
    /^```/.test(part) ? part : part.replace(/!!!(.*?)!!!/g, ':spoiler[$1]')
  ).join('');

  if (!enabled) return processedText;

  // 2. 累积式修复（不再中途返回）
  let needsFix = '';

  // 代码块修复
  const codeBlockCount = (processedText.match(/```/g) || []).length;
  if (codeBlockCount % 2 !== 0) needsFix += '\n```';

  // 数学公式修复
  const mathBlockCount = (processedText.match(/\$\$/g) || []).length;
  if (mathBlockCount % 2 !== 0) needsFix += '$$';

  // 行内元素修复（检查所有行）
  const lines = processedText.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    
    // 行内代码修复
    if ((line.match(/`/g) || []).length % 2 !== 0) {
      lines[i] = line + '`';
      continue;
    }

    // 粗体修复
    if (/\*\*[^^*]*$/.test(line)) {
      lines[i] = line.trimEnd() + '**';
      continue;
    }

    // 链接修复
    if (/(\!\[|\[)[^\]]*\]\([^\)]*$/.test(line)) {
      lines[i] = line + ')';
      continue;
    }
  }

  processedText = lines.join('\n');
  return processedText + needsFix;
};

// --- 模块二：自定义插件 (把指令变成HTML标签) ---
function remarkPluginDirectives() {
  return (tree: any) => {
    visit(tree, (node) => {
      if (['textDirective', 'leafDirective', 'containerDirective'].includes(node.type)) {
        const data = node.data || (node.data = {})
        const tagName = node.type === 'textDirective' ? 'span' : 'div'
        data.hName = tagName
        data.hProperties = { ...node.attributes, 'data-directive-name': node.name }
      }
    })
  }
}

// --- 模块三：流式引擎 Hook (打字机效果) ---
function useSmartStream(fullText: string, isStreaming: boolean, minSpeed: number, maxSpeed: number) {
  const [displayBuffer, setDisplayBuffer] = useState('')
  const fullTextRef = useRef(fullText) // 仓库：存最新文本
  const indexRef = useRef(0)           // 指针：存当前显示到哪了

  // 1. 实时把输入框的内容存进仓库
  useEffect(() => {
    fullTextRef.current = fullText
    if (fullText.length < indexRef.current) {
        indexRef.current = fullText.length
        setDisplayBuffer(fullText)
    }
  }, [fullText])

  // 2. 定时器搬运工
  useEffect(() => {
    const timer = setInterval(() => {
      const currentTarget = fullTextRef.current
      const currentCursor = indexRef.current
      if (currentCursor < currentTarget.length) {
        // 随机速度模拟
        const speed = Math.floor(Math.random() * (maxSpeed - minSpeed + 1)) + minSpeed
        const charsToAdd = Math.max(1, speed)
        const nextCursor = Math.min(currentCursor + charsToAdd, currentTarget.length)
        
        indexRef.current = nextCursor
        setDisplayBuffer(currentTarget.slice(0, nextCursor))
      }
    }, 50)
    return () => clearInterval(timer)
  }, [minSpeed, maxSpeed])

  // 3. 尾包逻辑：关闭流式瞬间显示全部
  useEffect(() => {
    if (!isStreaming) {
        indexRef.current = fullTextRef.current.length
        setDisplayBuffer(fullTextRef.current)
    }
  }, [isStreaming, fullText])

  return displayBuffer
}

// --- 模块四：主组件 (界面与交互) ---
function App() {
  const [input, setInput] = useState(defaultDoc)
  const [isStreaming, setIsStreaming] = useState(true)
  const [enableAutoFix, setEnableAutoFix] = useState(true)
  const [speedConfig, setSpeedConfig] = useState({ min: 1, max: 3 })

  const rawStreamText = useSmartStream(input, isStreaming, speedConfig.min, speedConfig.max)
  
  // 经过“流式”处理后，再过一遍“自动修复”
  const processedText = useMemo(
      () => autoFixMarkdown(rawStreamText, enableAutoFix), 
      [rawStreamText, enableAutoFix]
  )

  return (
    <div className="app-card">
      <header className="header">
        <div className="title-area">
            <h1>Markdown Renderer Pro</h1>
            <span className="subtitle">答辩演示版</span>
        </div>
        <div className="controls">
           <div className="control-group">
             <label>流速: </label>
             <input type="range" min="1" max="10" value={speedConfig.min} onChange={e => setSpeedConfig({...speedConfig, min: Number(e.target.value)})}/>
             <span>-</span>
             <input type="range" min="5" max="20" value={speedConfig.max} onChange={e => setSpeedConfig({...speedConfig, max: Number(e.target.value)})}/>
           </div>
           <label className="checkbox-label"><input type="checkbox" checked={enableAutoFix} onChange={e => setEnableAutoFix(e.target.checked)}/> 开启修复</label>
           <label className="checkbox-label btn-primary"><input type="checkbox" checked={isStreaming} onChange={e => setIsStreaming(e.target.checked)}/> {isStreaming ? '正在传输' : '传输完成'}</label>
        </div>
      </header>

      <div className="editor-body">
        <div className="pane left">
          <textarea className="input-area" value={input} onChange={(e) => setInput(e.target.value)} spellCheck={false}/>
        </div>
        <div className="pane right">
          <div className="output-area" id="preview-root">
            <ReactMarkdown
              remarkPlugins={[remarkGfm, remarkMath, remarkDirective, remarkPluginDirectives]}
              rehypePlugins={[rehypeKatex]}
              components={{
                // 代码块组件：强制黑底兜底逻辑
                code({node, inline, className, children, ...props}: any) {
                  const match = /language-(\w+)/.exec(className || '')
                  const content = String(children || '').replace(/\n$/, '')
                  
                  if (!inline) {
                    return (
                      <div style={{ backgroundColor: '#1e1e1e', borderRadius: '6px', margin: '1em 0', overflow: 'hidden' }}>
                        {match ? (
                          <SyntaxHighlighter style={vscDarkPlus} language={match[1]} PreTag="div" {...props} customStyle={{ margin: 0, borderRadius: 0, backgroundColor: 'transparent' }}>{content}</SyntaxHighlighter>
                        ) : (
                          <pre style={{ margin: 0, padding: '1em', color: '#e6e6e6', fontFamily: 'monospace' }}><code>{content}</code></pre>
                        )}
                      </div>
                    )
                  }
                  return <code className={className} {...props} style={{background: 'rgba(135,131,120,0.15)', padding: '0.2em 0.4em', borderRadius: '3px'}}>{children}</code>
                },
                // Callout组件 (支持 info, success, warning, danger)
                div({node, className, ...props}: any) {
                    if (props['data-directive-name'] === 'callout') return <div className={`callout callout-${props.type || 'info'}`}>{props.children}</div>
                    return <div className={className} {...props}>{props.children}</div>
                },
                // Badge 和 Spoiler 组件
                span({node, className, ...props}: any) {
                    const name = props['data-directive-name']
                    if (name === 'badge') return <span className={`badge badge-${props.type || 'default'}`}>{props.children}</span>
                    if (name === 'spoiler') return <span className="spoiler" title="刮开查看">{props.children}</span>
                    return <span className={className} {...props}>{props.children}</span>
                },
                // 链接点击拦截（平滑滚动）
                a({node, href, children, ...props}: any) {
                    const isAnchor = href?.startsWith('#');
                    return (
                        <a href={href} {...props} target={isAnchor ? undefined : "_blank"} onClick={(e) => {
                            if (isAnchor) {
                                e.preventDefault(); e.stopPropagation();
                                const id = decodeURIComponent(href.slice(1));
                                const target = document.getElementById(id);
                                const container = document.getElementById('preview-root');
                                if (target && container) {
                                    const offset = target.getBoundingClientRect().top - container.getBoundingClientRect().top;
                                    container.scrollBy({ top: offset - 20, behavior: 'smooth' });
                                }
                            }
                        }}>{children}</a>
                    )
                }
              }}
            >
              {processedText}
            </ReactMarkdown>
          </div>
        </div>
      </div>
    </div>
  )
}

const defaultDoc = `# 前端 Markdown 渲染器验收报告

本文档旨在全面演示 **Markdown Renderer Pro** 的各项核心能力。

## 1. GFM 扩展语法

### 任务列表与状态管理
- [x] **流式引擎**：支持平滑滚动与速度调节
- [x] **智能修复**：自动闭合代码块与标签
- [ ] **移动端适配**：响应式布局优化

### 宽表格测试
| 功能模块 | 优先级 | 状态 | 负责人 |
| :--- | :---: | :---: | ---: |
| 解析引擎 | P0 | ✅ Done | @CoreTeam |
| 数学公式 | P1 | ✅ Done | @MathTeam |
| 扩展指令 | P2 | 🚀 Beta | @UXTeam |

## 2. 数学公式渲染 (KaTeX)
**行内公式**：质能方程 $E=mc^2$。

**块级公式**：
$$
\\Gamma(z) = \\int_0^\\infty t^{z-1}e^{-t}dt
$$

## 3. 自定义指令系统


### 状态徽章 (Badges)
- :badge[默认 Default]
- :badge[成功 Success]{type=success}
- :badge[警告 Warning]{type=warning}
- :badge[危险 Danger]{type=danger}
- :badge[信息 Info]{type=info}

### 提示框 (Callouts)
:::callout[蓝色提示框 (Info)]{type=info}
这是一条普通信息，用于提示用户。
:::

:::callout[绿色成功框 (Success)]{type=success}
操作已成功完成！系统运行正常。
:::

:::callout[黄色警告框 (Warning)]{type=warning}
注意：请检查您的网络连接是否稳定。
:::

:::callout[红色危险框 (Danger)]{type=danger}
警告：删除操作不可恢复！
:::

### 防剧透黑幕 (Spoiler)
!!!警告：凶手就是那个侦探自己!!!

## 4. 交互式验收区 (Auto-fix)

**测试说明**：请在下方依次输入未闭合的语法进行测试。
1. **代码块**：\`\`\`js
2. **粗体**：\`**这是一段粗体\`
3. **公式**：\`$$\`

---
[^1]: 这是一个平滑滚动的脚注演示。
`

export default App
