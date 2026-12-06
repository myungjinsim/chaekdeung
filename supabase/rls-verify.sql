-- ============================================================================
-- 권한 검증: Supabase SQL Editor에서 RLS 정책과 승인 함수를 확인하는 스크립트
-- schema.sql과 seed.sql을 실행한 뒤 이 파일 전체를 실행합니다.
-- 임시 계정 3개(회원A·회원B·관리자)를 만들어 검사하고, 끝나면 모두 되돌립니다
-- (실제 데이터는 바뀌지 않음). 결과 표의 pass 열이 모두 true여야 합니다.
-- ============================================================================
create temp table if not exists rls_check(
  step int, actor text, action text, expected text, actual text, pass boolean
);
truncate rls_check;

do $$
declare
  member_a uuid := gen_random_uuid();
  member_b uuid := gen_random_uuid();
  admin_id uuid := gen_random_uuid();
  book bigint;
  bare_book bigint;
  item bigint;
  review bigint;
  rec bigint;
  spine bigint;
  quote bigint;
  n int;
  txt text;
  results jsonb := '[]'::jsonb;
  step int := 0;
begin
  begin
    insert into auth.users(id,email,raw_user_meta_data,raw_app_meta_data) values
      (member_a,'rls-a@example.test','{"name":"RLS 회원A"}','{"provider":"email"}'),
      (member_b,'rls-b@example.test','{"name":"RLS 회원B"}','{"provider":"google"}'),
      (admin_id,'rls-admin@example.test','{"name":"RLS 관리자"}','{"provider":"custom:naver"}');
    update public.profiles set user_type='admin' where id=admin_id;
    select id into book from public.books where has_spine order by id limit 1;
    select id into bare_book from public.books where not has_spine order by id limit 1;
    if book is null or bare_book is null then
      raise exception '먼저 seed.sql을 실행해 책 목록을 넣어 주세요.';
    end if;

    -- 1) 비회원(anon): 책은 읽고, 꽂기·프로필 읽기는 차단
    set local role anon;
    perform set_config('request.jwt.claims', '', true);
    select count(*) into n from public.books;
    step:=step+1; results:=results||jsonb_build_object('step',step,'actor','비회원','action','책 목록 조회','expected','허용','actual',n||'권 조회','pass',n>0);
    begin
      insert into public.shelf_items(user_id,book_id) values (member_a,book);
      step:=step+1; results:=results||jsonb_build_object('step',step,'actor','비회원','action','책장에 꽂기','expected','차단','actual','허용됨','pass',false);
    exception when insufficient_privilege then
      step:=step+1; results:=results||jsonb_build_object('step',step,'actor','비회원','action','책장에 꽂기','expected','차단','actual','차단 (42501)','pass',true);
    end;
    begin
      perform 1 from public.profiles;
      step:=step+1; results:=results||jsonb_build_object('step',step,'actor','비회원','action','회원 정보 조회','expected','차단','actual','허용됨','pass',false);
    exception when insufficient_privilege then
      step:=step+1; results:=results||jsonb_build_object('step',step,'actor','비회원','action','회원 정보 조회','expected','차단','actual','차단 (42501)','pass',true);
    end;
    reset role;

    -- 2) 회원A: 본인 이름으로 꽂고 감상평 작성
    set local role authenticated;
    perform set_config('request.jwt.claims', json_build_object('sub',member_a,'role','authenticated')::text, true);
    insert into public.shelf_items(book_id) values (book) returning id into item;
    insert into public.shelf_items(book_id) values (bare_book);
    insert into public.reviews(book_id,body) values (book,'RLS 검증 감상평') returning id into review;
    step:=step+1; results:=results||jsonb_build_object('step',step,'actor','회원A','action','책 꽂기 + 감상평 쓰기','expected','허용','actual','허용','pass',true);

    -- 3) 회원B: A의 책장·감상평을 바꾸거나 A 이름으로 꽂을 수 없음
    perform set_config('request.jwt.claims', json_build_object('sub',member_b,'role','authenticated')::text, true);
    update public.shelf_items set status='done' where id=item; get diagnostics n = row_count;
    step:=step+1; results:=results||jsonb_build_object('step',step,'actor','회원B','action','A의 책 상태 변경','expected','차단 (0행)','actual',n||'행 수정','pass',n=0);
    delete from public.shelf_items where id=item; get diagnostics n = row_count;
    step:=step+1; results:=results||jsonb_build_object('step',step,'actor','회원B','action','A의 책장에서 책 빼기','expected','차단 (0행)','actual',n||'행 삭제','pass',n=0);
    update public.reviews set body='B가 고침' where id=review; get diagnostics n = row_count;
    step:=step+1; results:=results||jsonb_build_object('step',step,'actor','회원B','action','A의 감상평 수정','expected','차단 (0행)','actual',n||'행 수정','pass',n=0);
    delete from public.reviews where id=review; get diagnostics n = row_count;
    step:=step+1; results:=results||jsonb_build_object('step',step,'actor','회원B','action','A의 감상평 삭제','expected','차단 (0행)','actual',n||'행 삭제','pass',n=0);
    begin
      insert into public.shelf_items(user_id,book_id) values (member_a,bare_book);
      step:=step+1; results:=results||jsonb_build_object('step',step,'actor','회원B','action','A 이름으로 꽂기','expected','차단','actual','허용됨','pass',false);
    exception when insufficient_privilege then
      step:=step+1; results:=results||jsonb_build_object('step',step,'actor','회원B','action','A 이름으로 꽂기','expected','차단','actual','차단 (42501)','pass',true);
    end;
    begin
      update public.profiles set user_type='admin' where id=member_b;
      step:=step+1; results:=results||jsonb_build_object('step',step,'actor','회원B','action','자기 역할을 관리자로 변경','expected','차단','actual','허용됨','pass',false);
    exception when insufficient_privilege then
      step:=step+1; results:=results||jsonb_build_object('step',step,'actor','회원B','action','자기 역할을 관리자로 변경','expected','차단','actual','차단 (42501)','pass',true);
    end;

    -- 4) 좋아요: B는 A의 감상평에 한 번만, A는 자기 글에 불가
    insert into public.review_likes(review_id) values (review);
    select like_count into n from public.reviews where id=review;
    step:=step+1; results:=results||jsonb_build_object('step',step,'actor','회원B','action','A의 감상평에 좋아요','expected','허용 (좋아요 1)','actual','좋아요 '||n,'pass',n=1);
    perform set_config('request.jwt.claims', json_build_object('sub',member_a,'role','authenticated')::text, true);
    begin
      insert into public.review_likes(review_id) values (review);
      step:=step+1; results:=results||jsonb_build_object('step',step,'actor','회원A','action','자기 감상평에 좋아요','expected','차단','actual','허용됨','pass',false);
    exception when insufficient_privilege then
      step:=step+1; results:=results||jsonb_build_object('step',step,'actor','회원A','action','자기 감상평에 좋아요','expected','차단','actual','차단 (42501)','pass',true);
    end;

    -- 5) 책장은 누구나 읽기: 비회원도 A의 책장을 읽음
    set local role anon;
    perform set_config('request.jwt.claims', '', true);
    select count(*) into n from public.shelf_items where user_id=member_a;
    step:=step+1; results:=results||jsonb_build_object('step',step,'actor','비회원','action','A의 책장 읽기','expected','허용 (2권)','actual',n||'권 조회','pass',n=2);
    reset role;

    -- 5-1) 책 순서 바꾸기: A는 자기 책장의 순서를 한 번에 바꾸고, B는 A의 책을 옮길 수 없음
    set local role authenticated;
    perform set_config('request.jwt.claims', json_build_object('sub',member_a,'role','authenticated')::text, true);
    perform public.chaekdeung_reorder_shelf(array(select id from public.shelf_items where user_id=member_a order by position desc));
    select position into n from public.shelf_items where id=item;
    step:=step+1; results:=results||jsonb_build_object('step',step,'actor','회원A','action','자기 책장의 책 순서 바꾸기','expected','허용 (첫 책이 2번째로)','actual',n||'번째','pass',n=2);
    perform set_config('request.jwt.claims', json_build_object('sub',member_b,'role','authenticated')::text, true);
    begin
      perform public.chaekdeung_reorder_shelf(array[item]);
      step:=step+1; results:=results||jsonb_build_object('step',step,'actor','회원B','action','A의 책 순서 바꾸기','expected','차단','actual','허용됨','pass',false);
    exception when others then
      step:=step+1; results:=results||jsonb_build_object('step',step,'actor','회원B','action','A의 책 순서 바꾸기','expected','차단','actual','차단 ('||sqlerrm||')','pass',sqlerrm='NOT_OWN_SHELF_ITEM');
    end;
    reset role;

    -- 5-2) 정지된 회원의 책장·감상평은 비회원에게 보이지 않음(정지를 풀면 다시 보임)
    perform public.chaekdeung_set_user_active(member_a, false);
    set local role anon;
    perform set_config('request.jwt.claims', '', true);
    select (select count(*) from public.shelf_items where user_id=member_a)
         + (select count(*) from public.reviews where user_id=member_a) into n;
    step:=step+1; results:=results||jsonb_build_object('step',step,'actor','비회원','action','정지된 A의 책장·감상평 읽기','expected','차단 (0행)','actual',n||'행 조회','pass',n=0);
    reset role;
    perform public.chaekdeung_set_user_active(member_a, true);

    -- 5-3) 문장: A가 꽂은 책에 문장을 남김. A는 자기 문장에 좋아요를 누를 수 없고,
    --      B는 A의 문장을 지우거나 자기 책장에 없는 책에 문장을 남길 수 없음
    set local role authenticated;
    perform set_config('request.jwt.claims', json_build_object('sub',member_a,'role','authenticated')::text, true);
    insert into public.quotes(book_id, body, page) values (book, 'RLS 검증 문장', 12) returning id into quote;
    begin
      insert into public.quote_likes(quote_id) values (quote);
      step:=step+1; results:=results||jsonb_build_object('step',step,'actor','회원A','action','자기 문장에 좋아요','expected','차단','actual','허용됨','pass',false);
    exception when insufficient_privilege then
      step:=step+1; results:=results||jsonb_build_object('step',step,'actor','회원A','action','자기 문장에 좋아요','expected','차단','actual','차단 (42501)','pass',true);
    end;
    perform set_config('request.jwt.claims', json_build_object('sub',member_b,'role','authenticated')::text, true);
    delete from public.quotes where id=quote; get diagnostics n = row_count;
    step:=step+1; results:=results||jsonb_build_object('step',step,'actor','회원B','action','A의 문장 지우기','expected','차단 (0행)','actual',n||'행 삭제','pass',n=0);
    begin
      insert into public.quotes(book_id, body) values (book, 'B가 꽂지 않은 책의 문장');
      step:=step+1; results:=results||jsonb_build_object('step',step,'actor','회원B','action','책장에 없는 책에 문장 남기기','expected','차단','actual','허용됨','pass',false);
    exception when foreign_key_violation then
      step:=step+1; results:=results||jsonb_build_object('step',step,'actor','회원B','action','책장에 없는 책에 문장 남기기','expected','차단','actual','차단 (23503)','pass',true);
    end;
    reset role;

    -- 6) 추천: B가 A의 책장에 책을 추천하고, 메모는 제3자(관리자가 아닌 다른 회원)에게 보이지 않으며, 결정은 A만
    select id into rec from public.chaekdeung_create_recommendation(member_a, member_b,
      (select id from public.books where id not in (book, bare_book) order by id limit 1), 'RLS 검증 메모');
    begin
      perform public.chaekdeung_decide_recommendation(rec, member_b, 'shelve');
      step:=step+1; results:=results||jsonb_build_object('step',step,'actor','회원B','action','남의 책장에 추천을 대신 꽂기','expected','차단','actual','허용됨','pass',false);
    exception when insufficient_privilege then
      step:=step+1; results:=results||jsonb_build_object('step',step,'actor','회원B','action','남의 책장에 추천을 대신 꽂기','expected','차단','actual','차단 (NOT_SHELF_OWNER)','pass',true);
    end;
    select status into txt from public.chaekdeung_decide_recommendation(rec, member_a, 'shelve');
    select count(*) into n from public.shelf_items where user_id=member_a and recommendation_id=rec;
    step:=step+1; results:=results||jsonb_build_object('step',step,'actor','회원A','action','추천받은 책 꽂기 (한 트랜잭션)','expected','추천 shelved + 책장 1권','actual','추천 '||txt||' + 책장 '||n||'권','pass',txt='shelved' and n=1);
    set local role authenticated;
    perform set_config('request.jwt.claims', json_build_object('sub',admin_id,'role','authenticated')::text, true);
    select count(*) into n from public.recommendations where id=rec;
    step:=step+1; results:=results||jsonb_build_object('step',step,'actor','관리자','action','추천 메모 조회','expected','허용 (1행)','actual',n||'행 조회','pass',n=1);

    -- 7) 책등 사진 제보: A가 올리고, 승인은 관리자만
    perform set_config('request.jwt.claims', json_build_object('sub',member_a,'role','authenticated')::text, true);
    insert into public.spine_submissions(book_id,image_path,width_px,height_px)
      values (bare_book, bare_book||'/00000000-0000-4000-8000-0000000000aa.jpg', 120, 1100) returning id into spine;
    begin
      insert into public.spine_submissions(book_id,image_path,width_px,height_px)
        values (book, book||'/00000000-0000-4000-8000-0000000000ab.jpg', 120, 1100);
      step:=step+1; results:=results||jsonb_build_object('step',step,'actor','회원A','action','책등 사진이 이미 있는 책에 제보','expected','차단','actual','허용됨','pass',false);
    exception when insufficient_privilege then
      step:=step+1; results:=results||jsonb_build_object('step',step,'actor','회원A','action','책등 사진이 이미 있는 책에 제보','expected','차단','actual','차단 (42501)','pass',true);
    end;
    reset role;
    begin
      perform public.chaekdeung_approve_spine_submission(spine, member_a,
        'https://example.supabase.co/storage/v1/object/public/spines/'||bare_book||'/00000000-0000-4000-8000-0000000000aa.jpg');
      step:=step+1; results:=results||jsonb_build_object('step',step,'actor','회원A','action','자기 제보를 직접 승인','expected','차단','actual','허용됨','pass',false);
    exception when insufficient_privilege then
      step:=step+1; results:=results||jsonb_build_object('step',step,'actor','회원A','action','자기 제보를 직접 승인','expected','차단','actual','차단 (REVIEWER_NOT_ADMIN)','pass',true);
    end;
    perform public.chaekdeung_approve_spine_submission(spine, admin_id,
      'https://example.supabase.co/storage/v1/object/public/spines/'||bare_book||'/00000000-0000-4000-8000-0000000000aa.jpg');
    select count(*) into n from public.books b join public.spine_submissions s on s.book_id=b.id
      where b.id=bare_book and b.has_spine and b.spine_submitted_by=member_a and s.status='approved' and s.reviewed_by=admin_id;
    step:=step+1; results:=results||jsonb_build_object('step',step,'actor','관리자','action','책등 사진 승인 (한 트랜잭션)','expected','책 + 제보 함께 변경','actual',case when n=1 then '함께 변경됨' else '반영 안 됨' end,'pass',n=1);

    -- 8) 관리자: 다른 회원의 감상평 삭제
    set local role authenticated;
    perform set_config('request.jwt.claims', json_build_object('sub',admin_id,'role','authenticated')::text, true);
    delete from public.reviews where id=review; get diagnostics n = row_count;
    step:=step+1; results:=results||jsonb_build_object('step',step,'actor','관리자','action','A의 감상평 삭제','expected','허용 (1행)','actual',n||'행 삭제','pass',n=1);
    reset role;

    -- 검사용 계정과 데이터를 모두 되돌립니다.
    raise exception using errcode='P0001', message='RLS_VERIFY_ROLLBACK';
  exception when sqlstate 'P0001' then
    reset role;
    if sqlerrm <> 'RLS_VERIFY_ROLLBACK' then raise; end if;
  end;
  insert into rls_check(step,actor,action,expected,actual,pass)
  select (r->>'step')::int, r->>'actor', r->>'action', r->>'expected', r->>'actual', (r->>'pass')::boolean
  from jsonb_array_elements(results) r;
end $$;

select step, actor, action, expected, actual, pass from rls_check order by step;
