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
test("summary rejects invalid model indexes and publishes only recorded facts",async t=>{
 t.mock.method(gemini,"generateText",async()=>"[0,1,99]");
 const update=t.mock.method(Match,"updateOne",async()=>({modifiedCount:1}));
 const publish=t.mock.fn();
 await summarize({matchId:"demo",cycle:2},"India",{totalRuns:6,wickets:0},[{runs:6,extras:0,batter:"A",bowler:"B",isLegal:true}],publish);
 assert.equal(update.mock.callCount(),1);
 assert.deepEqual(publish.mock.calls[0].arguments[1].summary,["India finished on 6/0.","A led with 6 runs.","1 sixes in the innings."]);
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
 assert.equal((await (await fetch(base+"matches")).json()).matches[0].matchId,"demo");
 assert.equal((await fetch(base+"matches/demo/predictions/me",{headers:{Authorization:"Bearer "+login.token}})).status,200);
});
