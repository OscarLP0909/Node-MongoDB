import express, { Express, Request, Response } from "express";
import { Task, User } from "./types";
import {
  Document,
  InsertOneResult,
  ObjectId,
  ReturnDocument,
  UpdateResult,
  WithId,
} from "mongodb";
import { client, dbName } from "../db/mongodb";

const app: Express = express();
const port: number = 3000;

app.use(express.static("public"));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

app.get("/", (req: Request, res: Response) => {
  res.redirect("/tasks");
});

app.get("/tasks", async (req: Request, res: Response) => {
  // TODO: Allow filtering by name/description/isDone/comma-separated ids
  // as we did with the file-based tasks
  //DONE

  const { name, description, isDone, id } = req.query; // Cogemos los campos que se ponga en la URL
  let objFilter: any = {}; // Creamos un objeto vacio donde añadiremos los campos que estén en la URL y luego utilizarlo en el find

  if (name) {
    objFilter.name = name;
  }
  if (description) {
    objFilter.description = description;
  }
  if (isDone) {
    const doneBool = isDone === "true";
    objFilter.isDone = doneBool;
  }
  if (id && typeof id === "string") {
    const idSplit = id.split(",");
    const idObj = idSplit.map((id) => {
      const idObj = new ObjectId(id);
      return idObj;
    });
    objFilter._id = { $in: idObj };
  }

  try {
    const taskDocuments: WithId<Document>[] = await client
      .db(dbName)
      .collection("tasks")
      .find(objFilter)
      .toArray();
    const tasks: Task[] = taskDocuments.map(
      (taskDocument: WithId<Document>) => {
        const { _id, name, isDone, description } = taskDocument;
        return {
          id: _id.toString(),
          name: String(name),
          description: String(description),
          isDone: Boolean(isDone),
        };
      },
    );

    res.send(tasks);
  } catch (error) {
    console.error("Error reading tasks from DB:", error);
    res.status(500).send([]);
  }
});

app.get("/tasks/:id", async (req: Request, res: Response) => {
  try {
    const taskDocument: WithId<Document> | null = await client
      .db(dbName)
      .collection("tasks")
      // What happens if the id is not a valid ObjectId? (e.g. too short)
      // Returns error
      .findOne({ _id: new ObjectId(req.params.id) });

    if (!taskDocument) {
      res.status(404).send("Task not found");
    } else {
      const { _id, name, done, description } = taskDocument;
      res.send({ id: _id.toString(), name, done, description });
    }
  } catch (error) {
    console.error("Error reading task from DB:", error);
    res.status(500).send("Error reading task");
  }
});

app.post("/tasks", async (req: Request, res: Response) => {
  const { name, description, isDone } = req.body;
  const newTask: Task = { name, description, isDone: isDone };
  // TODO: Error on non-unique names and bad params as we did on the file ones
  // - Name is required
  // - Description, if present, has to be a string
  // - isDone (received as done), if not present, defaults to false. If present, it has to be a boolean
  // DONE

  if (!name || typeof name !== "string") {
    res.status(400).send("Name is required");
    return;
  }
  if (description && typeof description !== "string") {
    res.status(400).send("Description has to be a string");
    return;
  }
  if (isDone === undefined) {
    newTask.isDone = false;
  } else if (typeof isDone !== "boolean") {
    res.status(400).send("isDone has to be a boolean");
    return;
  }

  try {
    const result: InsertOneResult<Document> = await client
      .db(dbName)
      .collection("tasks")
      .insertOne(newTask);

    // Any of these can be done, or result can be ignored
    // newTask.id = result.insertedId.toString();
    // newTask.id = delete newTask._id;
    console.log("Task added", newTask);
    res.sendStatus(201);
  } catch (error) {
    console.error("Error adding task to DB:", error);
    res.sendStatus(500);
  }
});

app.delete("/tasks/:id", async (req: Request, res: Response) => {
  const id = req.params.id;

  try {
    const result = await client
      .db(dbName)
      .collection("tasks")
      .deleteOne({ _id: new ObjectId(id) });
    console.log(`Tasks deleted: ${result.deletedCount}`);

    res.status(200).send();
  } catch (error) {
    // TODO: Try to get to this point by running a bad request!
    console.error("Error deleting tasks in DB:", error);
    res.status(500).send();
  }
});

app.put("/tasks/:id", async (req: Request, res: Response) => {
  const id = req.params.id;
  const idObj = new ObjectId(id);
  const { name, description, done } = req.body;
  const update: any = {};

  // TODO: This is wrong! Fix validations so we don't get surprising updates
  // DONE

  if (name !== undefined) {
    if (typeof name !== "string" || name === "") {
      res.status(400).send("Name not valid");
      return;
    }
    update.name = name;
  }
  if (description !== undefined) {
    if (typeof description !== "string" || description === "") {
      res.status(400).send("Description not valid");
      return;
    }
    update.description = description;
  }
  if (done !== undefined) {
    if (typeof done !== "boolean") {
      res.status(400).send("Done has to be a boolean");
      return;
    }
    update.isDone = done;
  }

  if (Object.keys(update).length === 0) {
    res.status(400).send("No changes");
    return;
  }

  try {
    const updatedTask = await client
      .db(dbName)
      .collection("tasks")
      .findOneAndUpdate(
        { _id: idObj },
        { $set: update },
        { returnDocument: "after" },
      );

    if (!updatedTask?.value) {
      res.status(404).send("Task not found");
    } else {
      console.log("Task updated", updatedTask);
      // TODO: Again, something's not quite right (_id field)
      //DONE
      const { _id, name, description, isDone } = updatedTask.value;
      res.status(200).send({ id: _id.toString(), name, description, isDone });
    }
  } catch (error) {
    console.error("Error updating task in DB:", error);
    res.status(500).send("Error updating task");
  }
});

app.get("/users", async (req, res) => {
  // TODO: Let's do this on MongoDB!
  //* DONE
  // As expected, users will go in client.db(dbName).collection("users")
  // User can be filtered by email or by name but, naturally, not by password

  const { name, email } = req.query; // Cogemos los campos que se ponga en la URL
  let usersFilter: any = {};

  if (typeof name === "string" && name.trim() !== "") {
    usersFilter.name = {
      $regex: name,
      $options: "i", // case insensitive
    };
  }
  if (typeof email === "string" && email.trim() !== "") {
    usersFilter.email = email;
  }

  try {
    const userDocuments: WithId<Document>[] = await client
      .db(dbName)
      .collection("users")
      .find(usersFilter)
      .toArray();
    const users = userDocuments.map((userDocument: WithId<Document>) => {
      const { _id, name, email } = userDocument;
      return {
        id: _id.toString(),
        name: String(name),
        email: String(email),
      };
    });
    res.send(users);
  } catch (error) {
    console.error("Error reading users from DB:", error);
    res.status(500).send([]);
  }
});

app.get("/users/:id", async (req, res) => {
  // TODO: MongoDB by id
  //* DONE

  const { id } = req.params;

  if (!ObjectId.isValid(id)) {
    res.status(400).send("Invalid user id");
  }

  try {
    const userDocument: WithId<Document> | null = await client
      .db(dbName)
      .collection("users")
      .findOne({ _id: new ObjectId(req.params.id) });

    if (!userDocument) {
      res.status(404).send("User not found");
    } else {
      const { _id, name, email } = userDocument;
      res.send({ id: _id.toString(), name, email });
    }
  } catch (error) {
    console.error("Error reading user from DB:", error);
    res.status(500).send("Error reading user");
  }
});

app.post("/register", async (req, res) => {
  // TODO:
  // - A user must have all three fields
  // - The email must follow the pattern XXX@YYY.ZZZ
  // - A user name can be repeated, but an email must be unique
  const { name, email, password } = req.body;

  if (!name || typeof name !== "string" || !name.trim()) {
    res.status(400).send("Name is required");
    return;
  }
  if (!email || typeof email !== "string" || !email.trim()) {
    res.status(400).send("Email has to be a string");
    return;
  }
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    res.status(400).send("Email must follow pattern xxx@yyy.zzz");
    return;
  }
  if (!password || typeof password !== "string" || !password.trim()) {
    res.status(400).send("Password is required and must be a string");
    return;
  }

  try {
    const existingUser = await client
      .db(dbName)
      .collection("users")
      .findOne({ email });

    if (existingUser) {
      res.status(400).send("Email already exists");
      return;
    }
    const newUser: User = { name, email, password };

    const result: InsertOneResult<Document> = await client
      .db(dbName)
      .collection("users")
      .insertOne(newUser);
    console.log("User added", newUser);
    res.sendStatus(201);
  } catch (error) {
    console.error("Error adding user to DB:", error);
    res.sendStatus(500);
  }
});

app.post("/login", async (req, res) => {
//*DONE
  const { email, password } = req.body;
  if (!email || typeof(email) !== "string" ||  !password || typeof(password) !== "string" ) {
    // TODO: Should these check for undefined or null or are they ok as they are?
    res.status(400).send("email and password required");
  } else {
    try {
    const userDocument: WithId<Document> | null = await client
      .db(dbName)
      .collection("users")
      .findOne({ email, password });

    if (!userDocument) {
      res.status(401).send("Invalid credentials");
    } else {
      const { _id, name, email } = userDocument;
      res.send({ id: _id.toString(), name, email });
    }
  } catch (error) {
    console.error("Error reading user from DB:", error);
    res.status(500).send("Error reading user");
  }
  }
});

app.delete("/users/:id", async (req, res) => {
  const { id } = req.params;
  if(!ObjectId.isValid(id)) {
    res.status(400).send("Invalid ID");
    return;
  }
  try {
    const result = await client
    .db(dbName)
    .collection("users")
    .deleteOne({_id: new ObjectId(id)});

    if(result.deletedCount === 0) {
      res.status(404).send("User not found");
      return;
    }
    res.status(200).send("User deleted");

  } catch (error) {
    console.error("Error deleting user from DB: ", error);
    res.status(500).send("Error deleting user");
  }
});

app.put("/users/:id", async(req, res) => {
  const { id } = req.params;
  const { name, email } = req.body;
  let updateFilter: any = {};

  if(!ObjectId.isValid(id)) {
    res.status(400).send("Invalid ID");
    return;
  }
  if (name !== undefined) {
      if (typeof name !== "string" || name === "") {
        res.status(400).send("Name not valid");
        return;
      }
      updateFilter.name = name;
    }
    if(email !== undefined) {
      if(typeof(email) !== "string" || email === "") {
        res.status(400).send("Email not valid");
        return;
      }
      updateFilter.email = email;
    }

    if (Object.keys(updateFilter).length === 0) {
    res.status(400).send("No changes");
    return;
  }
  try {
    const update = await client
    .db(dbName)
    .collection("users")
    .findOneAndUpdate(
      {_id: new ObjectId(id)},
      {$set: updateFilter},
      {returnDocument: "after"});
      if(!update?.value) {
        res.status(404).send("User not found");
        return;
      }
      console.log("User updated", update);
      const { _id, name, email } = update.value;
      res.status(200).send({ id: _id.toString(), name, email });
  } catch (error) {
    console.error("Error updating user in DB:", error);
    res.status(500).send("Error updating user");
  }
});

export { app };

// Start only if it's executed directly, not imported
if (require.main === module) {
  app.listen(port, () => {
    console.log(`Example app listening on port ${port}`);
  });
}
