const test=require("node:test");
const assert=require("node:assert/strict");
const {once}=require("node:events");
const {randomUUID}=require("node:crypto");
const mongoose=require("mongoose");
const app=require("../src/app");
const {prepareDemo}=require("../src/services/demo");
const {validEndpoint}=require("../src/services/push");
const Prediction=require("../src/models/Prediction");
const Match=require("../src/models/Match");
const {summarize}=require("../src/services/highlights");
const gemini=require("../src/services/geminiService");

test("push endpoints restricted to browser providers",()=>{
 assert.equal(validEndpoint("https://fcm.googleapis.com/fcm/send/abc"),true);
 for(const url of ["http://localhost/", "https://evil.example/", "https://fcm.googleapis.com.example/"])assert.equal(validEndpoint(url),false);
});
test("removing alerts only affects the signed-in fan and match",async t=>{
 const {unregister}=require("../src/services/push");
 const remove=t.mock.method(mongoose.model("Subscription"),"deleteOne",async()=>({deletedCount:1}));
 const endpoint="https://fcm.googleapis.com/fcm/send/abc";
 const req={user:{_id:"fan"},params:{id:"demo"},body:{endpoint}};
 const res={json:t.mock.fn(),status:t.mock.fn(()=>res)};
 await unregister(req,res);
 assert.deepEqual(remove.mock.calls[0].arguments[0],{userId:"fan",matchId:"demo",endpoint});
 assert.deepEqual(res.json.mock.calls[0].arguments[0],{enabled:false});
 req.body.endpoint=null;
 await unregister(req,res);
 assert.equal(res.status.mock.calls[0].arguments[0],400);
 assert.equal(remove.mock.callCount(),1);
});
test("summary rejects invalid model indexes and publishes only recorded facts",async t=>{
 t.mock.method(gemini,"generateText",async()=>"[0,1,99]");
 const update=t.mock.method(Match,"updateOne",async()=>({modifiedCount:1}));
 const publish=t.mock.fn();
 await summarize({matchId:"demo",cycle:2},"India",{totalRuns:6,wickets:0},[{runs:6,extras:0,batter:"A",bowler:"B",isLegal:true}],publish);
 assert.equal(update.mock.callCount(),1);
 assert.equal(update.mock.calls[0].arguments[1].$set.aiSummary,false);
 assert.deepEqual(publish.mock.calls[0].arguments[1].summary,["India finished on 6/0.","A led with 6 runs.","1 sixes in the innings."]);
});

test("delayed final highlights survive restart but never replace a newer innings", {skip:process.env.TEST_LOCAL_MONGO!=="1"},async t=>{
 const db="krikbuzz_test_"+randomUUID();
 await mongoose.connect("mongodb://127.0.0.1:27017/"+db);
 t.after(async()=>{
   try{if(mongoose.connection.name===db)await mongoose.connection.dropDatabase();}
   finally{await mongoose.disconnect();}
 });
 t.mock.method(gemini,"generateText",async()=>"[0,1,2]");
 const saved=await Match.create({matchId:"demo",teamA:"India",teamB:"Australia",
   battingTeam:"India",bowlingTeam:"Australia",cycle:2,currentInnings:1,status:"live"});
 const final={_id:saved._id,matchId:"demo",cycle:1,currentInnings:2,status:"completed"};
 const publish=t.mock.fn();
 const send=()=>summarize(final,"Australia",{totalRuns:4,wickets:0},
   [{runs:4,extras:0,batter:"A",bowler:"B",isLegal:true}],publish);
 await send();
 assert.equal((await Match.findById(saved._id)).summary[0],"Australia finished on 4/0.");
 assert.equal((await Match.findById(saved._id)).aiSummary,true);
 await Match.updateOne({_id:saved._id},{$set:{currentInnings:2,summary:["New innings"]}});
 await send();
 assert.deepEqual([...(await Match.findById(saved._id)).summary],["New innings"]);
 assert.equal(publish.mock.callCount(),1);
});

test("real auth and demo initialization contract",{skip:process.env.TEST_LOCAL_MONGO!=="1"},async t=>{
 const db="krikbuzz_test_"+randomUUID();
 await mongoose.connect("mongodb://127.0.0.1:27017/"+db,{serverSelectionTimeoutMS:3000});
 const secret=process.env.JWT_SECRET;
 process.env.JWT_SECRET=randomUUID();
 const server=app.listen(0,"127.0.0.1");
 t.after(async()=>{
 server.close();
 if(secret===undefined)delete process.env.JWT_SECRET;else process.env.JWT_SECRET=secret;
 try{if(mongoose.connection.name===db)await mongoose.connection.dropDatabase();}finally{await mongoose.disconnect();}
 });
 await Prediction.createIndexes();
 await Prediction.collection.createIndex({matchId:1,userId:1,innings:1,over:1},{unique:true});
 await prepareDemo();await prepareDemo();
 assert.equal(await Match.countDocuments({matchId:"demo"}),1);
 assert.ok(!(await Prediction.listIndexes()).some(i=>i.name==="matchId_1_userId_1_innings_1_over_1"));
 const base="http://127.0.0.1:"+server.address().port+"/api/";
 const send=(url,body)=>fetch(base+url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
 const data={name:"Fan",email:"test@example.invalid",password:randomUUID(),role:"admin"};
 assert.equal((await send("auth/signup",{name:[]})).status,400);
 const signup=await send("auth/signup",data);
 assert.equal(signup.status,201);
 assert.equal((await signup.json()).user.role,"fan");
 assert.equal((await send("auth/signup",data)).status,409);
 assert.equal((await send("auth/login",{...data,password:"invalid!"})).status,401);
 const login=await (await send("auth/login",data)).json();
 assert.ok(login.token && !login.user.password);
 const simulate=()=>fetch(base+"matches/demo/simulate",{method:"POST",headers:{Authorization:"Bearer "+login.token}});
 assert.equal((await simulate()).status,403);
 await mongoose.model("User").updateOne({email:data.email},{$set:{role:"admin"}});
 assert.equal((await simulate()).status,201);
 assert.equal((await (await fetch(base+"matches")).json()).matches[0].matchId,"demo");
 assert.equal((await fetch(base+"matches/demo/predictions/me",{headers:{Authorization:"Bearer "+login.token}})).status,200);
});
