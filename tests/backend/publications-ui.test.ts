// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { renderMarkdown } from '../../src/components/content/safe-preview';
import { mountPublications } from '../../src/components/content/publications';
import { homeAuthorId } from '../../src/config/home-feed';
import type { BackendRuntime, AuthSnapshot } from '../../src/lib/auth/runtime';
describe('publication editor contracts', () => {
  it('batches reactions for paginated feeds and retains public cards on member sign-in',async()=>{
    document.body.innerHTML='<section data-mode="list" data-feature="posts" data-home-feed="true" data-locale="vi" data-base="/hiens-nha/" data-epoch="1"><p data-feature-status></p><div data-feature-list></div><div data-publication-preview></div><button data-feature-more></button><button data-feature-refresh></button></section>';
    const panel=document.querySelector('section')!;
    let snapshot:AuthSnapshot={user:null,busy:false,error:null};
    let listener: (value:AuthSnapshot)=>void=()=>{};
    let page=0;
    const api={featureState:vi.fn().mockResolvedValue({source:'api',epoch:1,writes_enabled:true}),
      publications:vi.fn().mockImplementation(async()=>({items:Array.from({length:20},(_,i)=>({id:`20000000-0000-0000-0000-${String(page*20+i).padStart(12,'0')}`,entity_id:crypto.randomUUID(),author_id:homeAuthorId,published_revision:1,created_at:'2026-11-20T00:00:00Z',payload:{title:'Post',body:'Text',tags:[]}})),nextCursor:++page<3?String(page):null})),
      postReactions:vi.fn().mockImplementation(async(ids:string[])=>ids.map(post_id=>({post_id,heart:0,laugh:0,wow:0,mine:null}))),
    };
    const runtime={api,current:()=>snapshot,subscribe(fn:typeof listener){listener=fn;fn(snapshot);return()=>{};}} as unknown as BackendRuntime;
    const stop=mountPublications(panel,runtime);
    await vi.waitFor(()=>expect(panel.querySelectorAll('.social-post-card')).toHaveLength(20));
    panel.querySelector<HTMLButtonElement>('[data-feature-more]')!.click();
    await vi.waitFor(()=>expect(panel.querySelectorAll('.social-post-card')).toHaveLength(40));
    panel.querySelector<HTMLButtonElement>('[data-feature-more]')!.click();
    await vi.waitFor(()=>expect(panel.querySelectorAll('.social-post-card')).toHaveLength(60));
    const original=panel.querySelector('.social-post-card');
    snapshot={...snapshot,user:{id:'member',role:'member'}};listener(snapshot);
    await vi.waitFor(()=>expect(api.postReactions).toHaveBeenCalledTimes(5));
    expect(api.postReactions.mock.calls.map(call=>call[0].length)).toEqual([20,20,20,50,10]);
    expect(api.publications).toHaveBeenCalledTimes(3);expect(panel.querySelector('.social-post-card')).toBe(original);stop();
  });
  it('keeps HTML, MDX and unsafe links inert, preserving poem lines and safe provider-independent text', () => {
    const target = document.createElement('div');
    renderMarkdown(
      target,
      '# Title\nDòng một\nDòng hai\n<img src=x onerror=alert(1)>\n{import("evil")}\n[bad](javascript:alert(1))\n[ok](https://example.test)\n```\n<script>bad()</script>\n```',
      '/hiens-nha/',
    );
    expect(target.querySelector('img,script,iframe')).toBeNull();
    expect(target.textContent).toContain('Dòng mộtDòng hai');
    expect(target.querySelectorAll('a')).toHaveLength(1);
    expect(target.querySelector('a')?.href).toBe('https://example.test/');
    expect(target.querySelector('pre')?.textContent).toContain('<script>');
  });
  it('serial autosave retries reuse the key; logout clears text and invalidates an in-flight response', async () => {
    document.body.innerHTML =
      '<section data-mode="editor" data-feature="posts" data-locale="vi" data-base="/hiens-nha/" data-epoch="1"><p data-feature-status></p><div data-feature-list></div><div data-publication-preview></div><button data-feature-more></button><button data-feature-refresh></button><button data-delete-publication></button><form data-publication-form>' +
      [
        'title',
        'body',
        'kind',
        'category',
        'series',
        'order',
        'url',
        'description',
        'tags',
        'mediaCategory',
      ]
        .map((name) => `<input name="${name}">`)
        .join('') +
      '</form></section>';
    const el = document.querySelector('section')!,
      form = el.querySelector('form')!;
    let snapshot: AuthSnapshot = {
      user: { id: 'a', role: 'member' },
      busy: false,
      error: null,
    };
    let listener: (s: AuthSnapshot) => void = () => {};
    const save = vi.fn().mockRejectedValueOnce(new Error('network'));
    const api = {
      featureState: vi
        .fn()
        .mockResolvedValue({ source: 'api', epoch: 1, writes_enabled: true }),
      publications: vi.fn().mockResolvedValue({ items: [], nextCursor: null }),
      savePublication: save,
      publicationHistory: vi
        .fn()
        .mockResolvedValue({ items: [], nextCursor: null }),
    };
    const runtime = {
      api,
      current: () => snapshot,
      subscribe(fn: (s: AuthSnapshot) => void) {
        listener = fn;
        fn(snapshot);
        return () => {};
      },
    } as unknown as Pick<BackendRuntime, 'api' | 'current' | 'subscribe'>;
    const stop = mountPublications(el, runtime);
    await vi.waitFor(() => expect(api.publications).toHaveBeenCalled());
    const values = {
      title: 'A valid post',
      body: 'Private draft',
      kind: 'poem',
      category: 'Poetry',
      series: '',
      order: '1',
      tags: 'tag',
    };
    for (const [name, value] of Object.entries(values))
      (form.elements.namedItem(name) as HTMLInputElement).value = value;
    form.dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true }),
    );
    await vi.waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    expect(el.textContent).toContain('được giữ');
    let resolve: (v: unknown) => void = () => {};
    save.mockImplementationOnce(
      () =>
        new Promise((r) => {
          resolve = r;
        }),
    );
    form.dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true }),
    );
    await vi.waitFor(() => expect(save).toHaveBeenCalledTimes(2));
    expect(save.mock.calls[1]![2]).toBe(save.mock.calls[0]![2]);
    snapshot = { ...snapshot, user: null };
    listener(snapshot);
    resolve({ id: 'late', version: 1, payload: values });
    await Promise.resolve();
    await Promise.resolve();
    expect((form.elements.namedItem('body') as HTMLInputElement).value).toBe(
      '',
    );
    expect(el.textContent).not.toContain('Private draft');
    stop();
  });
 it('switching from posts to a new media draft keeps a valid category default',async()=>{
  document.body.innerHTML='<section data-mode="editor" data-feature="posts" data-locale="vi" data-base="/hiens-nha/" data-epoch="1"><p data-feature-status></p><div data-feature-list></div><div data-publication-preview></div><button data-feature-more></button><button data-feature-refresh></button><button data-delete-publication></button><select data-feature-select><option value="posts">Posts</option><option value="media">Media</option></select><form data-publication-form>'+['title','body','kind','category','series','order','url','description','tags'].map(name=>`<input name="${name}">`).join('')+'<select name="mediaCategory"><option value="music">Music</option><option value="video">Video</option></select></form></section>';
  const el=document.querySelector('section')!,form=el.querySelector('form')!,save=vi.fn().mockResolvedValue({id:'media',payload:{},version:1});const api={featureState:vi.fn().mockResolvedValue({source:'api',epoch:1,writes_enabled:true}),publications:vi.fn().mockResolvedValue({items:[],nextCursor:null}),savePublication:save};
  const runtime={api,current:()=>({user:{id:'a',role:'member'}}),subscribe(fn:Function){fn({user:{id:'a',role:'member'}});return()=>{};}} as unknown as Pick<BackendRuntime,'api'|'current'|'subscribe'>;const stop=mountPublications(el,runtime);await vi.waitFor(()=>expect(api.publications).toHaveBeenCalledTimes(1));const select=el.querySelector<HTMLSelectElement>('[data-feature-select]')!;select.value='media';select.dispatchEvent(new Event('change'));await vi.waitFor(()=>expect(api.publications).toHaveBeenCalledTimes(2));
  (form.elements.namedItem('title') as HTMLInputElement).value='Valid media';(form.elements.namedItem('url') as HTMLInputElement).value='https://youtu.be/l5WuCFObGGQ';expect((form.elements.namedItem('mediaCategory') as HTMLSelectElement).value).toBe('music');form.dispatchEvent(new Event('submit',{cancelable:true}));await vi.waitFor(()=>expect(save).toHaveBeenCalledWith('media',expect.objectContaining({category:'music'}),expect.any(String),null));stop();
 });

});

it('confirms Home deletion, cancels without a mutation, and sends the version-checked delete once',async()=>{
 document.body.innerHTML='<section data-mode="list" data-feature="posts" data-home-feed="true" data-locale="vi" data-base="/hiens-nha/" data-epoch="1"><p data-feature-status></p><div data-feature-list></div><div data-publication-preview></div><button data-feature-more></button><button data-feature-refresh></button></section>';
 const panel=document.querySelector('section')!;let deleted=false;
 const row={id:'20000000-0000-0000-0000-000000000001',version:7,revision:1,entity_id:crypto.randomUUID(),author_id:homeAuthorId,published_revision:1,created_at:'2026-11-20T00:00:00Z',payload:{title:'Post',body:'Text',tags:[]}};
 const api={featureState:vi.fn().mockResolvedValue({source:'api',epoch:1,writes_enabled:true}),publications:vi.fn().mockImplementation(async()=>({items:deleted?[]:[row],nextCursor:null})),postReactions:vi.fn().mockResolvedValue([]),publicationAction:vi.fn().mockImplementation(async()=>{deleted=true;return {deleted:true};})};
 const snapshot={user:{id:homeAuthorId,role:'owner'},busy:false,error:null};const runtime={api,current:()=>snapshot,subscribe(fn:any){fn(snapshot);return()=>{};}} as unknown as BackendRuntime;
 const previousConfirm=window.confirm,confirm=vi.fn().mockReturnValue(false);window.confirm=confirm;const stop=mountPublications(panel,runtime);
 try{
  await vi.waitFor(()=>expect(panel.querySelector('[data-delete-post]')).not.toBeNull());
  panel.querySelector<HTMLButtonElement>('[data-delete-post]')!.click();expect(confirm).toHaveBeenCalled();expect(api.publicationAction).not.toHaveBeenCalled();expect(panel.querySelector('.social-post-card')).not.toBeNull();
  confirm.mockReturnValue(true);const remove=panel.querySelector<HTMLButtonElement>('[data-delete-post]')!;remove.click();remove.click();
  await vi.waitFor(()=>expect(panel.querySelector('.social-post-card')).toBeNull());expect(api.publicationAction).toHaveBeenCalledTimes(1);expect(api.publicationAction).toHaveBeenCalledWith('posts',row.id,'delete',{expectedVersion:7},expect.any(String));
 }finally{stop();window.confirm=previousConfirm;}
});

it('filters Home pages using the shared catalogue and preserves owner/public read boundaries', async () => {
 const previousUrl = location.href;
 const category = {id:'cat-10000000-0000-0000-0000-000000000001',scope:'posts',label:'Tản mạn',label_en:null};
 window.history.replaceState(null,'','?category='+category.id);
 document.body.innerHTML='<section data-mode="list" data-feature="posts" data-home-feed="true" data-locale="vi" data-base="/hiens-nha/" data-epoch="1"><button data-owner-sign-out hidden></button><nav data-home-category-filter hidden></nav><p data-feature-status></p><div data-feature-list></div><div data-publication-preview></div><button data-feature-more></button><button data-feature-refresh></button></section>';
 const panel=document.querySelector('section')!;
 const row=(n:number, label:string, published:boolean, author=homeAuthorId)=>({id:'20000000-0000-0000-0000-'+String(n).padStart(12,'0'),entity_id:crypto.randomUUID(),author_id:author,published_revision:published?1:null,created_at:'2026-11-20T00:00:00Z',payload:{title:label,body:published?'Public fixture':'Private fixture',tags:[label],category:label}});
 const project=row(1,'Dự Án',true), reflection=row(2,'Tản mạn',true), hidden=row(3,'Tản mạn',false), visitor=row(4,'Tản mạn',true,'visitor');
 let snapshot:AuthSnapshot={user:{id:homeAuthorId,role:'owner'},busy:false,error:null};
 let listener:(value:AuthSnapshot)=>void=()=>{};
 const api={featureState:vi.fn().mockResolvedValue({source:'api',epoch:1,writes_enabled:true}),contentCategories:vi.fn().mockResolvedValue([category]),
   publications:vi.fn().mockImplementation(async(_feature,view,cursor)=>view==='mine'?{items:[project,reflection,hidden],nextCursor:null}:cursor?{items:[reflection,visitor],nextCursor:null}:{items:[project],nextCursor:'next'}),
   postReactions:vi.fn().mockResolvedValue([])};
 const runtime={api,current:()=>snapshot,subscribe(fn:typeof listener){listener=fn;fn(snapshot);return()=>{};}} as unknown as BackendRuntime;
 const stop=mountPublications(panel,runtime);
 try {
   await vi.waitFor(()=>expect(panel.querySelectorAll('.social-post-card')).toHaveLength(2));
   await vi.waitFor(()=>expect(panel.querySelector('[data-home-category-filter] [aria-current="page"]')?.textContent).toBe('Tản mạn'));
   expect(panel.querySelector<HTMLAnchorElement>('[data-home-category-id=""]')?.search).toBe('');
   expect(panel.querySelector('[data-home-category-id="family"]')).toBeNull();
   expect(panel.textContent).toContain('Private fixture');
   snapshot={user:null,busy:false,error:null};listener(snapshot);
   await vi.waitFor(()=>expect(panel.querySelector<HTMLButtonElement>('[data-feature-more]')!.hidden).toBe(false));
   expect(panel.querySelectorAll('.social-post-card')).toHaveLength(0);
   expect(panel.textContent).not.toContain('Private fixture');
   expect(panel.querySelector('[data-feature-status]')?.textContent).toContain('Xem thêm');
   panel.querySelector<HTMLButtonElement>('[data-feature-more]')!.click();
   await vi.waitFor(()=>expect(panel.querySelectorAll('.social-post-card')).toHaveLength(1));
   expect(api.publications.mock.calls.map(call=>call.slice(1))).toEqual([['mine',null],['public',null],['public','next'],['public','next']]);
   expect(panel.querySelector('[data-feature-more]')?.hasAttribute('hidden')).toBe(true);
   // Rename the last public post in the old category. Its historical tag is unchanged.
   reflection.payload.category = 'Chia sẻ';
   window.dispatchEvent(new Event('home-publication-published'));
   await vi.waitFor(()=>expect(panel.querySelector('[data-home-category-id="label:chia sẻ"]')?.textContent).toBe('Chia sẻ'));
   expect(panel.querySelector('[data-home-category-id="'+category.id+'"]')).toBeNull();
   expect(panel.querySelectorAll('.social-post-card')).toHaveLength(0);
 } finally {stop();window.history.replaceState(null,'',previousUrl);}
});
